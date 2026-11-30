// Structural types + runtime validation for the vendored mediabunny module
// (src/vendor/mediabunny.min.mjs, MPL-2.0). The session talks to the module
// only through these interfaces, so tests can stub it and the real ESM
// namespace satisfies the shape.

export interface WritableLike {
  write(data: unknown): Promise<void>
  close(): Promise<void>
  abort(): Promise<void>
}

export interface BufferTargetLike {
  buffer: ArrayBuffer | null
}

export interface OutputLike {
  target: { buffer?: ArrayBuffer | null }
  addVideoTrack(source: unknown, options: { frameRate?: number }): void
  start(): Promise<void>
  finalize(): Promise<void>
  cancel(): Promise<void>
}

export interface VideoSampleLike {
  close(): void
}

export interface VideoSampleSourceLike {
  add(sample: VideoSampleLike): Promise<void>
}

// Main-thread fallback source: paints straight from the canvas.
export interface CanvasSourceLike {
  add(timestamp: number, duration: number): Promise<void>
}

export interface MuxerModule {
  Output: new (opts: { format: unknown; target: unknown }) => OutputLike
  Mp4OutputFormat: new () => unknown
  BufferTarget: new () => BufferTargetLike
  StreamTarget: new (writable: WritableLike, opts?: { chunked?: boolean }) => unknown
  VideoSampleSource: new (opts: { codec: string; latencyMode: string; quality: unknown }) => VideoSampleSourceLike
  VideoSample: new (bitmap: unknown, opts: { timestamp: number; duration: number }) => VideoSampleLike
  CanvasSource: new (canvas: unknown, opts: { codec: string; latencyMode: string; quality: unknown }) => CanvasSourceLike
  Quality: new (opts: { bitrate: number }) => unknown
}

const REQUIRED_EXPORTS = [
  'Output', 'Mp4OutputFormat', 'BufferTarget', 'StreamTarget',
  'VideoSampleSource', 'VideoSample', 'CanvasSource', 'Quality',
] as const

// Same guard and same message as js/encode-worker.js: a partially-loaded
// vendor bundle must fail loudly, naming the missing export.
export function validateMuxer(mod: unknown): asserts mod is MuxerModule {
  const m = mod as Record<string, unknown> | null | undefined
  for (const name of REQUIRED_EXPORTS) {
    if (!m || !(name in m) || m[name] == null) {
      throw new Error('Video encoding library failed to load (vendor/mediabunny): missing ' + name)
    }
  }
}
