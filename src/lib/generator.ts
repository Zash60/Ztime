// Video generation orchestrator — TypeScript port of js/generator.js's
// VideoGenerator, with every platform touchpoint injected (support gate,
// fonts, canvas, painter, bitmaps, worker, muxer, save picker, clock) so the
// whole flow — worker path, main-thread fallback, cancel, unsupported — is
// testable under Vitest.
import { framePlan, encoderSettings } from './frame-plan'
import { resolveSaveHandle } from './save-target'
import { validateMuxer, type MuxerModule, type WritableLike } from './muxer'
import type { TimerConfig } from './config'
import type { FramePainter, PainterOptions } from './frame-painter'
import type { OutMessage } from '../workers/encode-session'
import type { SaveHandleLike } from '../workers/encode-session'

export interface GeneratorError extends Error {
  code?: string
  streamStarted?: boolean
  setupFailed?: boolean
}

export function cancelledError(): GeneratorError {
  return Object.assign(new Error('Generation cancelled'), { code: 'CANCELLED' })
}

// Wraps an encoder failure into the user-facing "unsupported" message.
export function unsupportedError(reason: string): GeneratorError {
  return new Error(
    'Cannot generate video: ' + reason + ' (WebCodecs H.264 encoding is required)'
  )
}

// The file name used for both the suggested save name and the fallback
// blob download.
export function suggestedName(): string {
  return 'speedrun-timer.mp4'
}

// MP4 (H.264/yuv420p) cannot carry an alpha channel. Resolve "transparent"
// to an explicit opaque fallback so the export is never silently wrong.
export function effectiveBackground(background: string): string {
  return background === 'transparent' ? '#000000' : background
}

// Progress throttle: only notify when the rounded percent changes, so a
// 3600-frame video fires ~100 updates instead of ~3600.
export function shouldReport(lastRounded: number, percent: number): boolean {
  return Math.min(100, Math.round(percent)) !== lastRounded
}

export interface SupportResult {
  ok: boolean
  reason?: string
}

export interface WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: ((event: { message?: string }) => void) | null
  postMessage(msg: unknown, transfer?: Transferable[]): void
  terminate(): void
}

export interface GeneratorDeps {
  checkSupport(width: number, height: number): Promise<SupportResult>
  ensureFont(font: { family: string; size: number }): Promise<void>
  createCanvas(width: number, height: number): HTMLCanvasElement
  createFramePainter(canvas: HTMLCanvasElement, opts: PainterOptions): FramePainter
  createImageBitmap(canvas: HTMLCanvasElement): Promise<ImageBitmap>
  createWorker(): WorkerLike
  importMuxer(): Promise<MuxerModule>
  // Raw File System Access picker — resolveSaveHandle() decides whether it
  // runs at all and maps AbortError / picker failures.
  pickSaveHandle(): Promise<SaveHandleLike | null>
  now(): number
  isCancelled?(): boolean
}

export interface ProgressDetail {
  frame: number
  total: number
  timeMs: number
}

export interface GenerateCallbacks {
  onProgress?(percent: number, detail: ProgressDetail): void
  onPhase?(text: string): void
}

export interface GenerateTimings {
  engine: 'worker' | 'main-thread'
  frames: number
  totalMs: number
  [key: string]: number | string
}

export interface GenerateResult {
  blob?: Blob
  streamed?: boolean
  suggestedName: string
  timings: GenerateTimings
}

const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0))

// Bounded in-flight window: backpressure without unbounded bitmaps.
const MAX_IN_FLIGHT = 3
const READY_WATCHDOG_MS = 15_000

export async function generate(
  config: TimerConfig,
  deps: GeneratorDeps,
  cb: GenerateCallbacks = {},
): Promise<GenerateResult> {
  const checkCancelled = () => {
    if (deps.isCancelled?.()) throw cancelledError()
  }

  // Capability gate first: never start work the browser cannot finish
  // (and never show a save dialog for it either).
  const support = await deps.checkSupport(config.width, config.height)
  if (!support.ok) throw unsupportedError(support.reason ?? 'unsupported')
  checkCancelled()

  const plan = framePlan(config.finalTimeMs, config.fps)
  const settings = encoderSettings(config)

  // Painting needs the document fonts, so both paths rasterize frames on
  // the main thread; the worker handles wrapping, encoding and muxing.
  await deps.ensureFont(config.font)
  checkCancelled()

  const save = await resolveSaveHandle(config, () => deps.pickSaveHandle())
  if (save.cancelled) {
    const e = cancelledError()
    e.message = 'Save cancelled.'
    throw e
  }
  const saveHandle = save.handle
  checkCancelled()

  const startedAt = deps.now()
  let result: GenerateResult
  try {
    result = await generateViaWorker(config, plan, saveHandle, settings, deps, cb, startedAt, checkCancelled)
  } catch (err) {
    const e = err as GeneratorError
    if (deps.isCancelled?.() || e.code === 'CANCELLED') throw e
    if (e.streamStarted) {
      // A partial file may already exist on disk — do not silently
      // double-encode over it, surface the failure instead.
      throw e
    }
    // The worker died before anything was written (missing APIs, import
    // failure, encoder error). Retry entirely in-page. If a save handle
    // was involved it was aborted by the worker, so re-using it simply
    // replaces an empty, aborted file.
    result = await generateViaMainThread(config, plan, saveHandle, settings, deps, cb, startedAt, checkCancelled)
  }
  try {
    console.info('[Ztime] encode timing', result.timings)
  } catch { /* console unavailable */ }
  return result
}

// Worker pipeline: the main thread paints + transfers ImageBitmaps, the
// worker owns VideoEncoder + muxer + optional disk stream.
function generateViaWorker(
  config: TimerConfig,
  plan: { times: number[]; duration: number },
  saveHandle: SaveHandleLike | null,
  settings: { bitrate: number; frameRate: number | null },
  deps: GeneratorDeps,
  cb: GenerateCallbacks,
  startedAt: number,
  checkCancelled: () => void,
): Promise<GenerateResult> {
  return new Promise((resolve, reject) => {
    let worker: WorkerLike
    try {
      worker = deps.createWorker()
    } catch (err) {
      const e = new Error('Web Worker unavailable: ' + (err instanceof Error ? err.message : String(err))) as GeneratorError
      e.setupFailed = true
      reject(e)
      return
    }

    const encodeBackground = effectiveBackground(config.background)
    const canvas = deps.createCanvas(config.width, config.height)
    // Painter hoists static canvas state; font was ensured by generate().
    const paint = deps.createFramePainter(canvas, {
      background: encodeBackground,
      font: config.font,
      format: config.format,
    })

    const totalFrames = plan.times.length
    const name = suggestedName()
    let paintMs = 0
    let bitmapMs = 0
    let settled = false
    // Startup watchdog: if the worker never posts 'ready' (hung or
    // un-loadable module), bail out so the caller can fall back in-page.
    const readyWatchdog = setTimeout(() => {
      const err = new Error('Encode worker failed to initialize in time') as GeneratorError
      err.setupFailed = true
      finish(() => reject(err))
    }, READY_WATCHDOG_MS)

    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(readyWatchdog)
      try { worker.terminate() } catch { /* already gone */ }
      fn()
    }

    // Same ~100 updates per export as before (ui churn unchanged).
    let lastRounded = -1
    const relayProgress = (m: { percent: number } & ProgressDetail) => {
      if (!cb.onProgress) return
      const min = Math.min(100, Math.round(m.percent))
      if (min !== lastRounded) {
        lastRounded = min
        cb.onProgress(min, m)
      }
    }

    worker.onmessage = (event) => {
      const m = (event.data || {}) as OutMessage & { type: string }
      if (m.type === 'phase') {
        if (cb.onPhase) cb.onPhase(m.text)
        return
      }
      if (m.type === 'ready') {
        if (cb.onPhase) cb.onPhase('Drawing frames…')
        void pump()
        return
      }
      if (m.type === 'frame-done') {
        frameDone()
        return
      }
      if (m.type === 'progress') {
        relayProgress(m)
        return
      }
      if (m.type === 'done') {
        const timings: GenerateTimings = {
          frames: totalFrames,
          paintMs: Math.round(paintMs),
          bitmapMs: Math.round(bitmapMs),
          totalMs: Math.round(deps.now() - startedAt),
          engine: 'worker',
          ...(m.timings as Record<string, number | string> | undefined),
        }
        if (m.streamed) {
          finish(() => resolve({ streamed: true, suggestedName: name, timings }))
        } else {
          finish(() => resolve({
            blob: new Blob([m.buffer as BlobPart], { type: 'video/mp4' }),
            suggestedName: name,
            timings,
          }))
        }
        return
      }
      if (m.type === 'cancelled') {
        finish(() => reject(cancelledError()))
        return
      }
      if (m.type === 'error') {
        const err = new Error(m.message || 'Video worker failed') as GeneratorError
        err.streamStarted = Boolean(saveHandle) && m.phase !== 'setup'
        if (m.phase === 'setup') err.setupFailed = true
        finish(() => reject(err))
        return
      }
    }

    worker.onerror = (event) => {
      // Load/parse failure — nothing was streamed yet.
      const err = new Error('Encode worker failed to start: ' + (event.message || 'unknown error')) as GeneratorError
      err.setupFailed = true
      err.streamStarted = false
      finish(() => reject(err))
    }

    let inFlight = 0
    let nextIndex = 0
    let frameWaiter: (() => void) | null = null
    const frameDone = () => {
      inFlight -= 1
      if (frameWaiter) {
        const w = frameWaiter
        frameWaiter = null
        w()
      }
    }

    const pump = async () => {
      try {
        while (nextIndex < totalFrames) {
          checkCancelled()
          if (deps.isCancelled?.()) {
            worker.postMessage({ type: 'cancel' })
            return // completion arrives as 'cancelled'
          }
          if (inFlight >= MAX_IN_FLIGHT) {
            await new Promise<void>((r) => { frameWaiter = r })
            continue
          }
          const i = nextIndex
          nextIndex += 1
          const tPaint = deps.now()
          paint(plan.times[i] * 1000, config.fps)
          paintMs += deps.now() - tPaint
          const tBitmap = deps.now()
          const bitmap = await deps.createImageBitmap(canvas)
          bitmapMs += deps.now() - tBitmap
          worker.postMessage({ type: 'frame', index: i, bitmap }, [bitmap as unknown as Transferable])
          inFlight += 1
          if (i % 60 === 0) await yieldToUI()
        }
      } catch (err) {
        const e = err as GeneratorError
        if (e.code === 'CANCELLED') {
          worker.postMessage({ type: 'cancel' })
          return
        }
        finish(() => reject(new Error(e.message || String(e))))
      }
    }

    worker.postMessage({
      type: 'init',
      times: plan.times,
      duration: plan.duration,
      bitrate: settings.bitrate,
      frameRate: settings.frameRate,
      width: config.width,
      height: config.height,
      saveHandle: saveHandle ?? null,
      suggestedName: name,
    })
  })
}

// In-page fallback: identical output, computed on the main thread. Used
// when the worker is unavailable or dies before streaming begins.
async function generateViaMainThread(
  config: TimerConfig,
  plan: { times: number[]; duration: number },
  saveHandle: SaveHandleLike | null,
  settings: { bitrate: number; frameRate: number | null },
  deps: GeneratorDeps,
  cb: GenerateCallbacks,
  startedAt: number,
  checkCancelled: () => void,
): Promise<GenerateResult> {
  checkCancelled()

  const mux = await deps.importMuxer()
  validateMuxer(mux)
  checkCancelled()

  const encodeBackground = effectiveBackground(config.background)
  const canvas = deps.createCanvas(config.width, config.height)

  let lastRounded = -1
  const report = (percent: number, extra: ProgressDetail) => {
    if (cb.onProgress && shouldReport(lastRounded, percent)) {
      lastRounded = Math.min(100, Math.round(percent))
      cb.onProgress(lastRounded, extra)
    }
  }
  const phase = (text: string) => {
    if (cb.onPhase) cb.onPhase(text)
  }

  // Font already ensured by generate(). Hoist static canvas state.
  const paint = deps.createFramePainter(canvas, {
    background: encodeBackground,
    font: config.font,
    format: config.format,
  })

  // Disk streaming when a handle was supplied (worker unavailable but the
  // user picked a file); otherwise the whole MP4 is buffered in memory.
  let writable: WritableLike | null = null
  let target: unknown
  if (saveHandle) {
    writable = await saveHandle.createWritable()
    target = new mux.StreamTarget(writable, { chunked: true })
  } else {
    target = new mux.BufferTarget()
  }

  const output = new mux.Output({
    format: new mux.Mp4OutputFormat(),
    target,
  })
  const source = new mux.CanvasSource(canvas, {
    codec: 'avc',
    // Realtime mode: no B-frames or pipeline delay, so the first frame
    // presents at t=0 instead of after an encoder-delay gap.
    latencyMode: 'realtime',
    quality: new mux.Quality({ bitrate: settings.bitrate }),
  })
  output.addVideoTrack(
    source,
    settings.frameRate ? { frameRate: settings.frameRate } : {}
  )

  let paintMs = 0
  let encodeMs = 0
  try {
    try {
      await output.start()
    } catch (err) {
      if (writable) { try { await writable.abort() } catch { /* best effort */ } }
      throw unsupportedError(err instanceof Error ? err.message : String(err))
    }
    checkCancelled()

    phase('Drawing frames…')
    for (let i = 0; i < plan.times.length; i++) {
      checkCancelled()
      const tPaint = deps.now()
      paint(plan.times[i] * 1000, config.fps)
      paintMs += deps.now() - tPaint
      // Awaited: respects writer and encoder backpressure (required by the
      // source contract; fire-and-forget starves hardware encoders).
      const tEncode = deps.now()
      try {
        await source.add(plan.times[i], plan.duration)
      } catch (err) {
        throw unsupportedError(err instanceof Error ? err.message : String(err))
      }
      encodeMs += deps.now() - tEncode

      // Yield periodically so the UI (incl. progress bar) stays responsive
      if (i % 60 === 0) await yieldToUI()

      report(((i + 1) / plan.times.length) * 90, {
        frame: i + 1,
        total: plan.times.length,
        timeMs: plan.times[i] * 1000,
      })
    }

    // Flush the encoder and finish the file
    checkCancelled()
    phase('Encoding video…')
    const tFinalize = deps.now()
    await output.finalize()
    const finalizeMs = deps.now() - tFinalize
    const timings: GenerateTimings = {
      frames: plan.times.length,
      paintMs: Math.round(paintMs),
      encodeMs: Math.round(encodeMs),
      finalizeMs: Math.round(finalizeMs),
      totalMs: Math.round(deps.now() - startedAt),
      engine: 'main-thread',
    }
    report(100, { frame: plan.times.length, total: plan.times.length, timeMs: config.finalTimeMs })

    if (saveHandle) {
      // finalize() closed the writable; nothing to download.
      return { streamed: true, suggestedName: suggestedName(), timings }
    }
    return {
      blob: new Blob([output.target.buffer as BlobPart], { type: 'video/mp4' }),
      suggestedName: suggestedName(),
      timings,
    }
  } catch (err) {
    // Free encoder resources on every failure path (cancel or error),
    // then rethrow.
    try { await output.cancel() } catch { /* already gone */ }
    if (writable) { try { await writable.abort() } catch { /* may not support abort */ } }
    throw err
  }
}
