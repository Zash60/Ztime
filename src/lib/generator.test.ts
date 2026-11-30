import { describe, it, expect, vi } from 'vitest'
import { generate, cancelledError, unsupportedError, type GeneratorDeps, type WorkerLike } from './generator'
import { DEFAULT_CONFIG, type TimerConfig } from './config'
import type { MuxerModule, WritableLike } from './muxer'
import type { SaveHandleLike } from '../workers/encode-session'

// ---- scripted fake worker -------------------------------------------------

type Emit = (m: unknown) => void

type Script = 'ok' | 'setup-error' | 'encode-error' | 'hang' | 'onerror'

class FakeWorker implements WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message?: string }) => void) | null = null
  posted: unknown[] = []
  terminated = false
  private total = 0
  private received = 0
  private script: Script
  private failPhase: 'setup' | 'encode'
  constructor(script: Script, failPhase: 'setup' | 'encode' = 'setup') {
    this.script = script
    this.failPhase = failPhase
  }
  postMessage(msg: unknown): void {
    this.posted.push(msg)
    const m = msg as { type: string; index?: number; times?: number[] }
    const emit: Emit = (r) => queueMicrotask(() => this.onmessage?.({ data: r }))
    if (m.type === 'init') {
      this.total = m.times?.length ?? 0
      if (this.script === 'ok' || this.script === 'encode-error') {
        emit({ type: 'phase', text: 'Loading video engine…' })
        emit({ type: 'ready' })
      } else if (this.script === 'setup-error') {
        emit({ type: 'phase', text: 'Loading video engine…' })
        emit({ type: 'error', message: 'worker setup boom', phase: this.failPhase })
      } else if (this.script === 'onerror') {
        queueMicrotask(() => this.onerror?.({ message: 'failed to load' }))
      } // 'hang': never ready — the watchdog path (not exercised here, 15s)
    } else if (m.type === 'frame') {
      this.received += 1
      if (this.script === 'encode-error' && this.received === 1) {
        emit({ type: 'error', message: 'encoder exploded mid-stream', phase: 'encode' })
        return
      }
      emit({ type: 'progress', percent: Math.min(90, Math.round((this.received / this.total) * 90)), frame: this.received, total: this.total, timeMs: 0 })
      emit({ type: 'frame-done', index: m.index, encodeMs: 1 })
      if (this.received >= this.total) {
        emit({ type: 'done', streamed: false, suggestedName: 'speedrun-timer.mp4', timings: { frames: this.total, encodeMs: 2, finalizeMs: 3 }, buffer: new ArrayBuffer(8) })
      }
    } else if (m.type === 'cancel') {
      emit({ type: 'cancelled' })
    }
  }
  terminate(): void { this.terminated = true }
}

// ---- stub muxer for the main-thread fallback ------------------------------

function mainThreadMuxer(st: { added: number; started: boolean; finalized: boolean; cancelled: boolean; buffer: ArrayBuffer; writableAbort: ReturnType<typeof vi.fn> }): MuxerModule {
  class Quality { opts: unknown; constructor(opts: unknown) { this.opts = opts } }
  class Mp4OutputFormat {}
  class BufferTarget { buffer = st.buffer }
  class StreamTarget { w: unknown; o: unknown; constructor(w: unknown, o: unknown) { this.w = w; this.o = o } }
  class VideoSample { b: unknown; o: unknown; constructor(b: unknown, o: unknown) { this.b = b; this.o = o } close() {} }
  class VideoSampleSource { o: unknown; constructor(o: unknown) { this.o = o } async add() {} }
  class CanvasSource {
    canvas: unknown; o: unknown
    constructor(canvas: unknown, o: unknown) { this.canvas = canvas; this.o = o }
    async add() { st.added += 1 }
  }
  class Output {
    target: unknown
    constructor(opts: { format: unknown; target: unknown }) { this.target = opts.target }
    addVideoTrack() {}
    async start() { st.started = true }
    async finalize() { st.finalized = true }
    async cancel() { st.cancelled = true }
  }
  return { Output, Mp4OutputFormat, BufferTarget, StreamTarget, VideoSampleSource, VideoSample, CanvasSource, Quality } as unknown as MuxerModule
}

// ---- deps factory ----------------------------------------------------------

function makeDeps(overrides: Partial<GeneratorDeps> = {}) {
  const worker = new FakeWorker('ok')
  const muxState = { added: 0, started: false, finalized: false, cancelled: false, buffer: new ArrayBuffer(16), writableAbort: vi.fn(async (): Promise<void> => {}) }
  const deps: GeneratorDeps = {
    checkSupport: async () => ({ ok: true }),
    ensureFont: async () => {},
    createCanvas: () => ({ width: 0, height: 0 }) as HTMLCanvasElement,
    createFramePainter: () => () => {},
    createImageBitmap: async () => ({ close: vi.fn() }) as unknown as ImageBitmap,
    createWorker: () => worker,
    importMuxer: async () => mainThreadMuxer(muxState),
    pickSaveHandle: async () => null,
    now: () => 0,
    ...overrides,
  }
  return { deps, worker, muxState }
}

const small: TimerConfig = { ...DEFAULT_CONFIG, finalTimeMs: 100, fps: 30 } // 4 frames

describe('generate', () => {
  it('produces a video/mp4 blob via the worker path and reports timings', async () => {
    const { deps } = makeDeps()
    const onProgress = vi.fn()
    const result = await generate(small, deps, { onProgress })
    expect(result.blob?.type).toBe('video/mp4')
    expect(result.streamed).toBeUndefined()
    expect(result.suggestedName).toBe('speedrun-timer.mp4')
    expect(result.timings.engine).toBe('worker')
    expect(result.timings.frames).toBe(4)
    expect(onProgress).toHaveBeenCalled()
    // progress values are whole percents
    for (const call of onProgress.mock.calls) expect(Number.isInteger(call[0])).toBe(true)
  })

  it('checks support first and never starts work on an unsupported browser', async () => {
    const createWorker = vi.fn()
    const { deps } = makeDeps({
      checkSupport: async () => ({ ok: false, reason: 'this browser has no WebCodecs VideoEncoder' }),
      createWorker,
    })
    await expect(generate(small, deps, {})).rejects.toThrow(/Cannot generate video: this browser has no WebCodecs VideoEncoder \(WebCodecs H\.264 encoding is required\)/)
    expect(createWorker).not.toHaveBeenCalled()
  })

  it('falls back to the main-thread path when the worker fails during setup', async () => {
    const { deps, muxState } = makeDeps({ createWorker: () => new FakeWorker('setup-error') })
    const result = await generate(small, deps, {})
    expect(result.blob?.type).toBe('video/mp4')
    expect(result.timings.engine).toBe('main-thread')
    expect(muxState.added).toBe(4)
    expect(muxState.finalized).toBe(true)
  })

  it('falls back when the worker constructor throws (no Worker at all)', async () => {
    const { deps, muxState } = makeDeps({ createWorker: () => { throw new Error('no workers') } })
    const result = await generate(small, deps, {})
    expect(result.timings.engine).toBe('main-thread')
    expect(muxState.added).toBe(4)
  })

  it('surfaces a mid-stream failure instead of double-encoding over a partial file', async () => {
    const handle: SaveHandleLike = { createWritable: vi.fn(async () => ({ write: vi.fn(), close: vi.fn(), abort: vi.fn() } as unknown as WritableLike)) }
    const { deps, muxState } = makeDeps({
      createWorker: () => new FakeWorker('encode-error'),
      pickSaveHandle: async () => handle,
    })
    await expect(generate({ ...small, saveToDisk: true }, deps, {})).rejects.toThrow(/encoder exploded mid-stream/)
    expect(muxState.added).toBe(0) // main-thread fallback never ran
  })

  it('cancels quietly mid-encode through the main-thread path', async () => {
    const abort = vi.fn(async (): Promise<void> => {})
    const handle: SaveHandleLike = { createWritable: vi.fn(async () => ({ write: vi.fn(async () => {}), close: vi.fn(async () => {}), abort } as unknown as WritableLike)) }
    let frames = 0
    const { deps, muxState, worker } = makeDeps({
      createWorker: () => { throw new Error('no workers') }, // force main-thread
      pickSaveHandle: async () => handle,
      isCancelled: () => frames >= 2,
      createImageBitmap: async () => ({ close: vi.fn() }) as unknown as ImageBitmap,
    })
    // count frames through the muxer stub
    const origImport = deps.importMuxer
    deps.importMuxer = async () => {
      const mux = await origImport()
      const CS = mux.CanvasSource
      mux.CanvasSource = class extends CS {
        async add(t: number, d: number) { frames += 1; return super.add(t, d) }
      } as never
      return mux
    }
    await expect(generate({ ...small, saveToDisk: true }, deps, {})).rejects.toMatchObject({ code: 'CANCELLED' })
    expect(worker.terminated).toBe(false) // worker was never created
    expect(muxState.cancelled).toBe(true) // output.cancel ran
    expect(abort).toHaveBeenCalled() // writable.abort ran — no partial file
  })

  it('cancels quietly when the save picker is aborted', async () => {
    const { deps, worker } = makeDeps({
      pickSaveHandle: async () => {
        throw Object.assign(new Error('abort'), { name: 'AbortError' })
      },
    })
    await expect(generate({ ...small, saveToDisk: true }, deps, {})).rejects.toMatchObject({
      code: 'CANCELLED',
      message: 'Save cancelled.',
    })
    expect(worker.posted).toHaveLength(0) // no init message was ever sent
  })

  it('cancels through the worker path: posts cancel and terminates the worker', async () => {
    let pumped = 0
    const { deps, worker } = makeDeps({
      isCancelled: () => pumped >= 1,
      createImageBitmap: async () => {
        pumped += 1
        return { close: vi.fn() } as unknown as ImageBitmap
      },
    })
    await expect(generate(small, deps, {})).rejects.toMatchObject({ code: 'CANCELLED' })
    expect(worker.posted.some((m) => (m as { type: string }).type === 'cancel')).toBe(true)
    expect(worker.terminated).toBe(true)
  })

  it('throttles progress to whole percents', async () => {
    const { deps } = makeDeps()
    const onProgress = vi.fn()
    await generate({ ...DEFAULT_CONFIG, finalTimeMs: 1000, fps: 240 }, deps, { onProgress }) // 241 frames
    expect(onProgress.mock.calls.length).toBeLessThanOrEqual(100)
    for (const call of onProgress.mock.calls) expect(Number.isInteger(call[0])).toBe(true)
  })
})

describe('error factories', () => {
  it('cancelledError carries code CANCELLED', () => {
    expect(cancelledError().code).toBe('CANCELLED')
  })
  it('unsupportedError wraps the reason with the WebCodecs copy', () => {
    expect(unsupportedError('nope').message).toBe('Cannot generate video: nope (WebCodecs H.264 encoding is required)')
  })
})
