import { describe, it, expect } from 'vitest'
import { frameTimes, framePlan, estimate, bitrateFor, trackOptions, encoderSettings } from './frame-plan'
import { DEFAULT_CONFIG } from './config'

// Ports js/generator.js's pure math + js/config.js's estimate warning rule.
describe('frameTimes', () => {
  it('starts at 0 and ends exactly on the final split', () => {
    const t = frameTimes(1000, 60)
    expect(t[0]).toBe(0)
    expect(t[t.length - 1]).toBe(1000)
    expect(t).toHaveLength(61)
  })
  it('lands on the 29.97 grid with no drift', () => {
    const fps = 30000 / 1001
    const t = frameTimes(5000, fps)
    const d = 1000 / fps
    expect(t[1]).toBeCloseTo(d, 9)
    expect(t[t.length - 1]).toBe(5000)
  })
  it('handles 1fps and 240fps', () => {
    expect(frameTimes(2000, 1)).toHaveLength(3)
    expect(frameTimes(1000, 240)).toHaveLength(241)
  })
  it('framePlan converts to seconds with a constant duration', () => {
    const plan = framePlan(1000, 50)
    expect(plan.times[1]).toBeCloseTo(0.02, 9)
    expect(plan.duration).toBeCloseTo(0.02, 9)
  })
})

describe('trackOptions', () => {
  it('carries integer and standard fractional rates as fps metadata', () => {
    expect(trackOptions(60)).toEqual({ frameRate: 60 })
    expect(trackOptions(30000 / 1001)).toEqual({ frameRate: 30000 / 1001 })
  })
  it('omits fps for arbitrary fractional rates', () => {
    expect(trackOptions(47.3)).toEqual({})
  })
})

describe('bitrateFor / encoderSettings', () => {
  it('scales with pixels and fps, never below the 30fps baseline', () => {
    expect(bitrateFor(1920, 1080, 30)).toBe(518_400)
    expect(bitrateFor(1920, 1080, 60)).toBe(1_036_800)
    expect(bitrateFor(1920, 1080, 10)).toBe(518_400)
  })
  it('reports frameRate null for arbitrary fractional fps', () => {
    expect(encoderSettings({ ...DEFAULT_CONFIG, fps: 47.3 })).toEqual({ bitrate: expect.any(Number), frameRate: null })
  })
})

describe('estimate', () => {
  it('counts frames like the current app', () => {
    expect(estimate(DEFAULT_CONFIG).frames).toBe(3601)
    expect(estimate(DEFAULT_CONFIG).seconds).toBe(60)
  })
  it('stays quiet on small renders', () => {
    expect(estimate(DEFAULT_CONFIG).warning).toBe('')
  })
  it('warns word-for-word past 7200 frames', () => {
    const big = estimate({ ...DEFAULT_CONFIG, finalTimeMs: 121_000 }) // 7261 frames
    expect(big.frames).toBe(7261)
    expect(big.warning).toBe(' — big render: keep this tab in front until it finishes.')
  })
  it('warns on 4K past 1800 frames (the heavy4k rule)', () => {
    const big = estimate({ ...DEFAULT_CONFIG, width: 3840, height: 2160, finalTimeMs: 61_000 })
    expect(big.frames).toBe(3661)
    expect(big.warning).toBe(' — big render: keep this tab in front until it finishes.')
  })
  it('does not warn on 4K under 1800 frames', () => {
    expect(estimate({ ...DEFAULT_CONFIG, width: 3840, height: 2160, finalTimeMs: 20_000 }).warning).toBe('')
  })
})