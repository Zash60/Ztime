import { describe, it, expect } from 'vitest'
import { parseTime, validateConfig, DEFAULT_CONFIG } from './config'
import { FONT_FAMILIES } from './fonts'

describe('parseTime', () => {
  it('parses MM:SS.mmm and HH:MM:SS.mmm', () => {
    expect(parseTime('01:00.000')).toBe(60_000)
    expect(parseTime('1:02:03.456')).toBe(3_723_456)
  })
  it('is NaN-safe, never throws', () => {
    expect(parseTime('')).toBeNaN()
    expect(parseTime('abc')).toBeNaN()
    expect(parseTime('1:2:3:4')).toBeNaN()
    expect(parseTime('01:00.0.0')).toBeNaN()
    expect(parseTime('-1:00')).toBeNaN()
  })
})

describe('validateConfig', () => {
  it('accepts the defaults', () => { expect(validateConfig(DEFAULT_CONFIG).ok).toBe(true) })
  it('rejects fps out of 1–240 with the current field copy', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, fps: 0 })
    expect(r.ok).toBe(false)
    expect(r.fields.fps).toBe('Enter 1–240 (30 for most captures, 60 for smooth splits).')
    expect(r.summary).toBe('FPS must be a number between 1 and 240')
  })
  it('rejects a non-positive final time with the current field copy', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, finalTimeMs: 0 })
    expect(r.fields.finalTime).toBe('Use minutes, seconds, milliseconds — e.g. 01:00.000.')
  })
  it('rejects font size out of 8–200', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, font: { ...DEFAULT_CONFIG.font, size: 7 } })
    expect(r.fields.fontSize).toBe('Enter 8–200 px.')
  })
})

const REMOVED_FONTS = [
  'Roboto Mono', 'Noto Sans Mono', 'Overpass Mono',
  'Cousine', 'Kode Mono', 'Sometype Mono',
] as const

const KEPT_FONTS = [
  'JetBrains Mono', 'Space Mono', 'Share Tech Mono', 'Ubuntu Mono',
  'Cascadia Code', 'VT323', 'IBM Plex Mono', 'Source Code Pro',
  'Fira Code', 'Inconsolata', 'PT Mono', 'DM Mono', 'Anonymous Pro',
  'Cutive Mono', 'Red Hat Mono', 'Azeret Mono', 'Martian Mono',
  'Spline Sans Mono', 'B612 Mono', 'Fragment Mono', 'System monospace',
] as const

describe('FONT_FAMILIES', () => {
  it('ships the 20 vendored faces + system fallback in the chosen order', () => {
    expect(FONT_FAMILIES.map((f) => f.label)).toEqual([...KEPT_FONTS])
    expect(FONT_FAMILIES).toHaveLength(21)
    expect(FONT_FAMILIES[0].value).toBe('JetBrains Mono')
    expect(FONT_FAMILIES[20].cssFamily).toBe('monospace')
  })

  it('does not offer the removed look-alike faces', () => {
    for (const name of REMOVED_FONTS) {
      expect(FONT_FAMILIES.some((f) => f.value === name)).toBe(false)
    }
  })

  it('quotes every vendored family for cssFamily use', () => {
    expect(FONT_FAMILIES[0].cssFamily).toBe("'JetBrains Mono', monospace")
  })
})