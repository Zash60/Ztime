import { describe, it, expect, vi } from 'vitest'
import { createEncodeSession, type BitmapLike, type SaveHandleLike } from './encode-session'
import type { MuxerModule, WritableLike } from '../lib/muxer'

// Minimal structural stub of the vendored mediabunny module: records calls,
// simulates target.buffer / finalize / cancel and the disk writable.
// (No constructor parameter properties: tsconfig sets erasableSyntaxOnly.)
interface Stub {
  samples: { bitmap: unknown; opts: unknown; closed: boolean }[]
  added: unknown[]
  started: boolean
  finalized: boolean
  cancelled: boolean
  buffer: ArrayBuffer
  writable: WritableLike & { abort: ReturnType<typeof vi.fn> }
  streamTargetUsed: boolean
}

function stubMuxer(st: Stub): MuxerModule {
  class Quality { opts: unknown; constructor(opts: unknown) { this.opts = opts } }
  class Mp4OutputFormat {}
  class BufferTarget { buffer = st.buffer }
  class StreamTarget {
    writable: unknown; opts: unknown
    constructor(writable: unknown, opts: unknown) { this.writable = writable; this.opts = opts; st.streamTargetUsed = true }
  }
  class VideoSample {
    bitmap: unknown; opts: unknown; closed = false
    constructor(bitmap: unknown, opts: unknown) { this.bitmap = bitmap; this.opts = opts; st.samples.push(this as never) }
    close() { this.closed = true }
  }
  class VideoSampleSource {
    opts: unknown
    constructor(opts: unknown) { this.opts = opts }
    async add(sample: unknown) { st.added.push(sample) }
  }
  class CanvasSource {
    canvas: unknown; opts: unknown
    constructor(canvas: unknown, opts: unknown) { this.canvas = canvas; this.opts = opts }
    async add(_timestamp: number, _duration: number) {}
  }
  class Output {
    target: unknown
    constructor(opts: { format: unknown; target: unknown }) { this.target = opts.target }
    addVideoTrack(_source: unknown, _opts: unknown) {}
    async start() { st.started = true }
    async finalize() { st.finalized = true }
    async cancel() { st.cancelled = true }
  }
  return { Output, Mp4OutputFormat, BufferTarget, StreamTarget, VideoSampleSource, VideoSample, CanvasSource, Quality } as unknown as MuxerModule
}

function makeStub(): Stub {
  return {
    samples: [], added: [], started: false, finalized: false, cancelled: false,
    buffer: new ArrayBuffer(8),
    writable: {
      write: vi.fn(async (_data: unknown): Promise<void> => {}),
      close: vi.fn(async (): Promise<void> => {}),
      abort: vi.fn(async (): Promise<void> => {}),
    },
    streamTargetUsed: false,
  }
}

const fakeBitmap = (): BitmapLike => ({ close: vi.fn() })

const initParams = {
  times: [0, 1 / 60],
  duration: 1 / 60,
  bitrate: 1e6,
  frameRate: 60 as number | null,
  width: 320,
  height: 240,
  saveHandle: null as SaveHandleLike | null,
  suggestedName: 'speedrun-timer.mp4',
}

describe('encode session', () => {
  it('posts phase + ready after init and encodes each frame once', async () => {
    const st = makeStub()
    const post = vi.fn()
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(st), post })
    await s.init(initParams)
    expect(post).toHaveBeenCalledWith({ type: 'phase', text: 'Loading video engine…' })
    expect(post).toHaveBeenCalledWith({ type: 'ready' })
    expect(st.started).toBe(true)
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    await s.frame({ index: 1, bitmap: fakeBitmap() })
    expect(st.added).toHaveLength(2)
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'progress', frame: 2, total: 2 }))
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'frame-done', index: 1 }))
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'done', streamed: false, buffer: st.buffer }))
    expect(st.finalized).toBe(true)
  })

  it('closes every VideoSample it consumes', async () => {
    const st = makeStub()
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(st), post: vi.fn() })
    await s.init(initParams)
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    await s.frame({ index: 1, bitmap: fakeBitmap() })
    expect(st.samples).toHaveLength(2)
    expect(st.samples.every((x) => x.closed)).toBe(true)
  })

  it('caps progress at 90 percent until finalize', async () => {
    const st = makeStub()
    const post = vi.fn()
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(st), post })
    await s.init(initParams)
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    const p1 = post.mock.calls.map((c) => c[0]).find((m) => m.type === 'progress')
    expect(p1.percent).toBe(45)
    await s.frame({ index: 1, bitmap: fakeBitmap() })
    const p2 = post.mock.calls.map((c) => c[0]).filter((m) => m.type === 'progress').at(-1)
    expect(p2.percent).toBe(90)
  })

  it('streams to disk through the save handle when present', async () => {
    const st = makeStub()
    const post = vi.fn()
    const handle: SaveHandleLike = { createWritable: vi.fn(async () => st.writable) }
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(st), post })
    await s.init({ ...initParams, saveHandle: handle })
    expect(handle.createWritable).toHaveBeenCalled()
    expect(st.streamTargetUsed).toBe(true)
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    await s.frame({ index: 1, bitmap: fakeBitmap() })
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'done', streamed: true }))
    const done = post.mock.calls.map((c) => c[0]).find((m) => m.type === 'done')
    expect(done.buffer).toBeUndefined()
  })

  it('aborts the writable and posts cancelled on cancel mid-encode', async () => {
    const st = makeStub()
    const post = vi.fn()
    const handle: SaveHandleLike = { createWritable: vi.fn(async () => st.writable) }
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(st), post })
    await s.init({ ...initParams, saveHandle: handle })
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    await s.cancel()
    expect(st.writable.abort).toHaveBeenCalled()
    expect(st.cancelled).toBe(true)
    expect(post).toHaveBeenCalledWith({ type: 'cancelled' })
    // Frames after cancel are dropped and their bitmaps closed.
    const bmp = fakeBitmap()
    await s.frame({ index: 1, bitmap: bmp })
    expect(bmp.close).toHaveBeenCalled()
    expect(st.added).toHaveLength(1)
  })

  it('posts error with phase and leaves no writable behind when init fails', async () => {
    const post = vi.fn()
    const s = createEncodeSession({ importMuxer: async () => { throw new Error('boom') }, post })
    await s.init(initParams)
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: 'boom', phase: 'setup' }))
    expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ready' }))
  })

  it('posts error with phase encode when a frame fails mid-stream', async () => {
    const st = makeStub()
    const post = vi.fn()
    const failing = stubMuxer(st)
    const origSource = failing.VideoSampleSource
    failing.VideoSampleSource = class extends origSource {
      async add() { throw new Error('encoder exploded') }
    } as never
    const s = createEncodeSession({ importMuxer: async () => failing, post })
    await s.init(initParams)
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: 'encoder exploded', phase: 'encode' }))
    expect(st.cancelled).toBe(true) // output.cancel() ran via releasePartial
  })
})
