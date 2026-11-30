// Timer display formatting — TypeScript port of js/timer.js (identical output).
// Pure: no DOM, no dependencies. The frame-grid rounding is what makes the
// exported timer frame-accurate, so it must stay bit-for-bit compatible.

export type TimerFormat =
  | 'mmm' | 'cc' | 'd' | 's'
  | 'hmmm' | 'hcc' | 'hd' | 'hs'
  | 'ssmmm' | 'sscc' | 'ssd'

export const TIMER_FORMATS: readonly TimerFormat[] = [
  'mmm', 'cc', 'd', 's', 'hmmm', 'hcc', 'hd', 'hs', 'ssmmm', 'sscc', 'ssd',
]

// Snap to the nearest frame gridline for this fps, then round to whole
// milliseconds for display (60fps frames show 000, 017, 033…).
export function roundMs(timeMs: number, fps: number): number {
  const frameDuration = 1000 / fps
  const gridTime = Math.round(timeMs / frameDuration) * frameDuration
  return Math.round(gridTime)
}

export function formatTime(timeMs: number, fps: number, format: TimerFormat = 'mmm'): string {
  const roundedMs = roundMs(timeMs, fps)
  const totalSeconds = Math.floor(roundedMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const ms = Math.floor(roundedMs % 1000)

  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')

  const fraction = (digits: number): string => {
    if (digits === 2) return String(Math.floor(ms / 10)).padStart(2, '0')
    if (digits === 1) return String(Math.floor(ms / 100))
    return String(ms).padStart(3, '0')
  }

  switch (format) {
    case 'hmmm': return `${hours}:${mm}:${ss}.${fraction(3)}`
    case 'hcc': return `${hours}:${mm}:${ss}.${fraction(2)}`
    case 'hd': return `${hours}:${mm}:${ss}.${fraction(1)}`
    case 'hs': return `${hours}:${mm}:${ss}`
    case 'ssmmm': return `${totalSeconds}.${fraction(3)}`
    case 'sscc': return `${totalSeconds}.${fraction(2)}`
    case 'ssd': return `${totalSeconds}.${fraction(1)}`
    case 's': return `${Math.floor(totalSeconds / 60)}:${ss}`
    case 'cc': return `${Math.floor(totalSeconds / 60)}:${ss}.${fraction(2)}`
    case 'd': return `${Math.floor(totalSeconds / 60)}:${ss}.${fraction(1)}`
    case 'mmm':
    default: return `${Math.floor(totalSeconds / 60)}:${ss}.${fraction(3)}`
  }
}