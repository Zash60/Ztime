// Testable encode session — the logic of js/encode-worker.js extracted so it
// runs under Vitest with an injected muxer loader and post() sink.
//
// Division of labor (unchanged): the MAIN thread paints each frame on its
// canvas — it owns the document Font Loading API, and canvas 2D in workers
// silently ignores FontFaces registered there — then hands an ImageBitmap to
// the encode path. The session owns the H.264 encoder, the MP4 muxer
// (vendored mediabunny) and, optionally, the file stream to disk.
//
// Protocol (messages):
//   in : init params  (see EncodeInitParams)
//   out: { type:'phase', text:'Loading video engine…' }
//   out: { type:'ready' }
//   in : { index, bitmap }
//   out: { type:'progress', percent, frame, total, timeMs }
//   out: { type:'frame-done', index, encodeMs }
//   in : cancel
//   out: { type:'cancelled' } | { type:'done', ... } | { type:'error', message, phase }
//
// Nothing in this file may touch document/window/self — the worker adapter
// (encode.worker.ts) supplies post(); tests supply a stub.
import { validateMuxer, type MuxerModule, type WritableLike } from '../lib/muxer'

// The worker receives real ImageBitmap / FileSystemFileHandle objects; the
// session only needs these narrow shapes.
export interface BitmapLike {
  close(): void
}

export interface SaveHandleLike {
  createWritable(): Promise<WritableLike>
}

export interface EncodeInitParams {
  times: number[]
  duration: number
  bitrate: number
  frameRate: number | null
  width: number
  height: number
  saveHandle: SaveHandleLike | null
  suggestedName: string
}

export interface EncodeFrameParams {
  index: number
  bitmap: BitmapLike
}

export interface ProgressMessage {
  type: 'progress'
  percent: number
  frame: number
  total: number
  timeMs: number
}

export type OutMessage =
  | { type: 'phase'; text: string }
  | { type: 'ready' }
  | ProgressMessage
  | { type: 'frame-done'; index: number; encodeMs: number }
  | { type: 'cancelled' }
  | { type: 'error'; message: string; phase: string }
  | { type: 'done'; streamed: boolean; suggestedName: string; timings: { frames: number; encodeMs: number; finalizeMs: number }; buffer?: ArrayBuffer }

export interface EncodeSessionDeps {
  importMuxer(): Promise<MuxerModule>
  post(msg: OutMessage): void
}

export interface EncodeSession {
  init(params: EncodeInitParams): Promise<void>
  frame(params: EncodeFrameParams): Promise<void>
  cancel(): Promise<void>
}

// Wire protocol as the worker receives it (the old self.onmessage payloads).
export type InMessage =
  | ({ type: 'init' } & EncodeInitParams)
  | ({ type: 'frame' } & EncodeFrameParams)
  | { type: 'cancel' }

interface SessionState {
  mux: MuxerModule
  output: import('../lib/muxer').OutputLike
  source: import('../lib/muxer').VideoSampleSourceLike
  writable: import('../lib/muxer').WritableLike | null
  streamed: boolean
  suggestedName: string
  times: number[]
  duration: number
  total: number
  received: number
  encodeMs: number
  cancelled: boolean
}

type Phase = 'setup' | 'encode' | 'finalize'

export function createEncodeSession(deps: EncodeSessionDeps): EncodeSession {
  let state: SessionState | null = null
  let phase: Phase = 'setup'

  async function releasePartial(): Promise<void> {
    const s = state
    state = null
    if (!s) return
    try { await s.output.cancel() } catch { /* best effort */ }
    if (s.writable) {
      // Leave no half-written file behind on cancel/error.
      try { await s.writable.abort() } catch { /* already closed */ }
    }
  }

  async function handleInit(msg: EncodeInitParams): Promise<void> {
    phase = 'setup'
    deps.post({ type: 'phase', text: 'Loading video engine…' })

    const mux = await deps.importMuxer()
    validateMuxer(mux)

    let target: unknown
    let writable: import('../lib/muxer').WritableLike | null = null
    if (msg.saveHandle) {
      // Disk stream: bytes are written as they are encoded instead of being
      // accumulated in memory. Ideal for 4K and long exports.
      writable = await msg.saveHandle.createWritable()
      target = new mux.StreamTarget(writable, { chunked: true })
    } else {
      target = new mux.BufferTarget()
    }

    const output = new mux.Output({
      format: new mux.Mp4OutputFormat(),
      target,
    })
    const source = new mux.VideoSampleSource({
      codec: 'avc',
      latencyMode: 'realtime',
      quality: new mux.Quality({ bitrate: msg.bitrate }),
    })
    // Only integer fps / exact x/1001 fractional rates go into the track;
    // anything else relies on exact per-sample durations.
    output.addVideoTrack(source, msg.frameRate ? { frameRate: msg.frameRate } : {})

    try {
      await output.start()
    } catch (err) {
      if (writable) { try { await writable.abort() } catch { /* ignore */ } }
      throw err
    }

    state = {
      mux,
      output,
      source,
      writable,
      streamed: !!msg.saveHandle,
      suggestedName: msg.suggestedName || 'speedrun-timer.mp4',
      times: msg.times,
      duration: msg.duration,
      total: msg.times.length,
      received: 0,
      encodeMs: 0,
      cancelled: false,
    }
    phase = 'encode'
    deps.post({ type: 'ready' })
  }

  async function handleFrame(msg: EncodeFrameParams): Promise<void> {
    const s = state
    if (!s || s.cancelled) {
      if (msg.bitmap && typeof msg.bitmap.close === 'function') {
        try { msg.bitmap.close() } catch { /* ignore */ }
      }
      return
    }

    const started = performance.now()
    // VideoSample wraps the bitmap in a VideoFrame (timestamps in seconds,
    // matching the CanvasSource path it mirrors). It MUST be closed once
    // consumed — otherwise mediabunny reports it as leaked at GC time.
    const sample = new s.mux.VideoSample(msg.bitmap, {
      timestamp: s.times[msg.index],
      duration: s.duration,
    })
    try {
      await s.source.add(sample)
    } finally {
      try { sample.close() } catch { /* consumed or already closed */ }
    }
    const encodeMs = performance.now() - started

    s.encodeMs += encodeMs
    s.received += 1

    const percent = Math.min(90, Math.round((s.received / s.total) * 90))
    const progress: ProgressMessage = {
      type: 'progress',
      percent,
      frame: s.received,
      total: s.total,
      timeMs: s.times[msg.index] * 1000,
    }
    deps.post(progress)
    deps.post({ type: 'frame-done', index: msg.index, encodeMs })

    if (s.received >= s.total) {
      phase = 'finalize'
      const finalizeStart = performance.now()
      await s.output.finalize()
      const finalizeMs = performance.now() - finalizeStart
      const done = {
        type: 'done' as const,
        streamed: s.streamed,
        suggestedName: s.suggestedName,
        timings: { frames: s.total, encodeMs: Math.round(s.encodeMs), finalizeMs: Math.round(finalizeMs) },
      }
      if (s.streamed) {
        // finalize() closes the writable; just report success.
        state = null
        deps.post(done)
      } else {
        const buffer = s.output.target.buffer ?? undefined
        state = null
        // The worker adapter transfers the buffer without a copy.
        deps.post({ ...done, buffer })
      }
    }
  }

  async function handleCancel(): Promise<void> {
    await releasePartial()
    deps.post({ type: 'cancelled' })
  }

  return {
    init: async (params) => {
      try {
        await handleInit(params)
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : String(err)
        await releasePartial()
        deps.post({ type: 'error', message, phase })
      }
    },
    frame: async (params) => {
      try {
        await handleFrame(params)
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : String(err)
        await releasePartial()
        deps.post({ type: 'error', message, phase })
      }
    },
    cancel: handleCancel,
  }
}
