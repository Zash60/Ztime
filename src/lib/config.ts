// Timer configuration — TypeScript port of js/config.js's pure parts.
// Error copy is the current app's, verbatim: it is user-facing behavior.
import { TIMER_FORMATS, type TimerFormat } from './timer'

export interface TimerFont {
  family: string
  size: number
  color: string
}

export interface TimerConfig {
  finalTime: string // raw text as typed (controlled input)
  finalTimeMs: number // parsed from finalTime; NaN when invalid
  fps: number
  width: number
  height: number
  background: string
  saveToDisk: boolean
  font: TimerFont
  format: TimerFormat
}

export interface ValidationResult {
  ok: boolean
  fields: Partial<Record<'finalTime' | 'fps' | 'fontSize', string>>
  summary: string
}

export const DEFAULT_CONFIG: TimerConfig = {
  finalTime: '01:00.000',
  finalTimeMs: 60_000,
  fps: 60,
  width: 1920,
  height: 1080,
  background: '#000000',
  saveToDisk: false,
  font: { family: 'JetBrains Mono', size: 180, color: '#ffffff' },
  format: 'mmm',
}

export const RESOLUTIONS: readonly { value: string; width: number; height: number; label: string }[] = [
  { value: '1280x720', width: 1280, height: 720, label: '1280×720 (HD)' },
  { value: '1920x1080', width: 1920, height: 1080, label: '1920×1080 (Full HD)' },
  { value: '3840x2160', width: 3840, height: 2160, label: '3840×2160 (4K)' },
]

export const BACKGROUNDS: readonly { value: string; label: string }[] = [
  { value: '#000000', label: 'Black' },
  { value: '#ffffff', label: 'White' },
  { value: '#ff0000', label: 'Red' },
  { value: '#00ff00', label: 'Green' },
  { value: '#0000ff', label: 'Blue' },
]

export const FORMAT_LABELS: Record<TimerFormat, string> = {
  mmm: 'M:SS.mmm', cc: 'M:SS.cc', d: 'M:SS.d', s: 'M:SS',
  hmmm: 'H:MM:SS.mmm', hcc: 'H:MM:SS.cc', hd: 'H:MM:SS.d', hs: 'H:MM:SS',
  ssmmm: 'SS.mmm', sscc: 'SS.cc', ssd: 'SS.d',
}

export const FORMATS: readonly TimerFormat[] = TIMER_FORMATS

// Parse "MM:SS.mmm" or "HH:MM:SS.mmm" → milliseconds.
// Returns NaN for malformed input, never throws.
export function parseTime(raw: string): number {
  if (typeof raw !== 'string') return NaN
  const parts = raw.split(':')
  if (parts.length !== 2 && parts.length !== 3) return NaN
  const secParts = parts[parts.length - 1].split('.')
  if (secParts.length > 2) return NaN
  const seconds = Number(secParts[0])
  const ms = secParts.length === 2 ? Number(secParts[1].padEnd(3, '0').slice(0, 3)) : 0
  const minutes = Number(parts[parts.length - 2])
  const hours = parts.length === 3 ? Number(parts[0]) : 0
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds) || !Number.isFinite(ms)) return NaN
  if (hours < 0 || minutes < 0 || seconds < 0 || ms < 0) return NaN
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms
}

// Same rules and same copy as js/config.js's validate(). The config carries
// both the raw text and the parsed value, so the panel can show field errors
// without re-reading the DOM.
export function validateConfig(config: TimerConfig): ValidationResult {
  const errors: string[] = []
  const fields: ValidationResult['fields'] = {}

  if (!Number.isFinite(config.fps) || config.fps < 1 || config.fps > 240) {
    errors.push('FPS must be a number between 1 and 240')
    fields.fps = 'Enter 1–240 (30 for most captures, 60 for smooth splits).'
  }
  if (!Number.isFinite(config.finalTimeMs) || config.finalTimeMs <= 0) {
    errors.push('Final time must be valid (MM:SS.mmm) and greater than 0')
    fields.finalTime = 'Use minutes, seconds, milliseconds — e.g. 01:00.000.'
  }
  if (!Number.isFinite(config.width) || !Number.isFinite(config.height) || config.width <= 0 || config.height <= 0) {
    errors.push('Resolution must be positive')
  }
  if (!Number.isFinite(config.font.size) || config.font.size < 8 || config.font.size > 200) {
    errors.push('Font size must be between 8 and 200 px')
    fields.fontSize = 'Enter 8–200 px.'
  }

  return { ok: errors.length === 0, fields, summary: errors.join(', ') }
}