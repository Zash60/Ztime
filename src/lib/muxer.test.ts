import { describe, it, expect } from 'vitest'
import { validateMuxer } from './muxer'

const NAMES = ['Output', 'Mp4OutputFormat', 'BufferTarget', 'StreamTarget', 'VideoSampleSource', 'VideoSample', 'CanvasSource', 'Quality'] as const

function completeModule() {
  return Object.fromEntries(NAMES.map((n) => [n, class {}]))
}

describe('validateMuxer', () => {
  it('throws naming the missing export when the module is incomplete', () => {
    expect(() => validateMuxer({ Output: 1 })).toThrow(/missing Mp4OutputFormat/)
    expect(() => validateMuxer({ Output: 1 })).toThrow(/vendor\/mediabunny/)
  })

  it('throws naming the first missing export in check order', () => {
    const mod = completeModule() as Record<string, unknown>
    delete mod.VideoSample
    expect(() => validateMuxer(mod)).toThrow(/missing VideoSample/)
  })

  it('throws on null/undefined modules', () => {
    expect(() => validateMuxer(null)).toThrow(/missing Output/)
    expect(() => validateMuxer(undefined)).toThrow(/missing Output/)
  })

  it('passes a complete module', () => {
    expect(() => validateMuxer(completeModule())).not.toThrow()
  })
})
