import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { derivePhase, useGenerateFlow, type FlowDeps } from './useGenerateFlow'
import { DEFAULT_CONFIG } from '../lib/config'
import type { GeneratorDeps } from '../lib/generator'
import type { MuxerModule, WritableLike } from '../lib/muxer'

const small = { ...DEFAULT_CONFIG, finalTimeMs: 100, fps: 30 } // 4 frames

function makeDeps(overrides: Partial<GeneratorDeps> = {}): FlowDeps {
  return {
    checkSupport: async () => ({ ok: true }),
    ensureFont: async () => {},
    createCanvas: () => ({ width: 0, height: 0 }) as HTMLCanvasElement,
    createFramePainter: () => () => {},
    createImageBitmap: async () => ({ close: vi.fn() }) as unknown as ImageBitmap,
    createWorker: () => {
      throw new Error('no workers')
    },
    importMuxer: async () => stubMuxer(),
    pickSaveHandle: async () => null,
    now: () => 0,
    ...overrides,
  }
}

function stubMuxer(): MuxerModule {
  class Quality { opts: unknown; constructor(opts: unknown) { this.opts = opts } }
  class Mp4OutputFormat {}
  class BufferTarget { buffer = new ArrayBuffer(16) }
  class StreamTarget { w: unknown; o: unknown; constructor(w: unknown, o: unknown) { this.w = w; this.o = o } }
  class VideoSample { b: unknown; o: unknown; constructor(b: unknown, o: unknown) { this.b = b; this.o = o } close() {} }
  class VideoSampleSource { o: unknown; constructor(o: unknown) { this.o = o } async add() {} }
  class CanvasSource { c: unknown; o: unknown; constructor(c: unknown, o: unknown) { this.c = c; this.o = o } async add() {} }
  class Output {
    target: unknown
    constructor(opts: { format: unknown; target: unknown }) { this.target = opts.target }
    addVideoTrack() {}
    async start() {}
    async finalize() {}
    async cancel() {}
  }
  return { Output, Mp4OutputFormat, BufferTarget, StreamTarget, VideoSampleSource, VideoSample, CanvasSource, Quality } as unknown as MuxerModule
}

describe('derivePhase', () => {
  it('names the exact frame and timer value mid-render', () => {
    expect(derivePhase(42, { timeMs: 25_200 }, { ...DEFAULT_CONFIG, format: 'mmm' }))
      .toBe('Drawing 0:25.200 — 42%')
  })
  it('falls back to plain percent without detail', () => {
    expect(derivePhase(42)).toBe('Drawing frames… 42%')
  })
  it('switches to encoding past 90', () => {
    expect(derivePhase(95)).toBe('Encoding video…')
  })
  it('keeps integer percents only', () => {
    expect(derivePhase(42.7, { timeMs: 100, frame: 1, total: 2 })).toBe('Drawing 0:00.100 — 43%')
  })
})

describe('useGenerateFlow', () => {
  it('keeps config on an unsupported-browser failure and offers retry', async () => {
    const config = { ...small }
    const { result } = renderHook(() => useGenerateFlow({ config, deps: makeDeps({
      checkSupport: async () => ({ ok: false, reason: 'this browser has no WebCodecs VideoEncoder' }),
    }) }))
    await act(async () => { await result.current.start() })
    expect(result.current.state).toBe('error')
    expect(result.current.error).toContain('WebCodecs H.264 encoding is required')
    expect(config.finalTimeMs).toBe(100) // config object untouched
    expect(result.current.retry).toBeTypeOf('function')
  })

  it('finishes with the split time in the finish card', async () => {
    const { result } = renderHook(() => useGenerateFlow({ config: small, deps: makeDeps() }))
    await act(async () => { await result.current.start() })
    expect(result.current.state).toBe('done')
    expect(result.current.finish?.time).toBe('0:00.100')
    expect(result.current.finish?.detail).toContain('speedrun-timer.mp4')
    expect(result.current.finish?.detail).toContain('1920×1080')
  })

  it('reports the file streamed to disk in the finish detail', async () => {
    const handle = { createWritable: vi.fn(async () => ({ write: vi.fn(), close: vi.fn(), abort: vi.fn() } as unknown as WritableLike)) }
    const { result } = renderHook(() => useGenerateFlow({ config: { ...small, saveToDisk: true }, deps: makeDeps({
      pickSaveHandle: async () => handle,
    }) }))
    await act(async () => { await result.current.start() })
    expect(result.current.state).toBe('done')
    expect(result.current.finish?.detail).toContain('streamed to disk')
  })

  it('cancel returns to idle silently', async () => {
    const abort = vi.fn(async (): Promise<void> => {})
    const handle = { createWritable: vi.fn(async () => ({ write: vi.fn(async () => {}), close: vi.fn(async () => {}), abort } as unknown as WritableLike)) }
    const { result } = renderHook(() => useGenerateFlow({ config: { ...small, saveToDisk: true }, deps: makeDeps({
      pickSaveHandle: async () => handle,
      isCancelled: (() => {
        let calls = 0
        // The orchestrator checks cancellation three times before starting;
        // script the abort once the writable is open and frames are flowing.
        return () => ++calls > 6
      })(),
    }) }))
    await act(async () => { await result.current.start() })
    expect(result.current.state).toBe('idle')
    expect(result.current.error).toBeUndefined()
    expect(abort).toHaveBeenCalled()
  })

  it('shows phase text from the generator', async () => {
    const { result } = renderHook(() => useGenerateFlow({ config: small, deps: makeDeps() }))
    await act(async () => { await result.current.start() })
    await waitFor(() => expect(result.current.phase).toBe('Encoding video…'))
  })
})
