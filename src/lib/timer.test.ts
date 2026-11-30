import { describe, it, expect } from 'vitest'
import { formatTime, roundMs } from './timer'

// Expectations mirror the current js/timer.js exactly — the spec demands
// identical output. Note the 60fps grid: 3723456ms snaps to 3723450ms, so
// the fraction prints as .450, not .456.
describe('roundMs', () => {
  it('snaps to the 60fps grid', () => { expect(roundMs(1234, 60)).toBe(1233) }) // 16.667ms grid
  it('snaps to the 29.97 grid', () => { expect(roundMs(1000, 30000 / 1001)).toBe(1001) })
})

describe('formatTime', () => {
  const t = 3723456 // 1:02:03.456 → snaps to 1:02:03.450 on the 60fps grid
  it('formats all 11 formats', () => {
    expect(formatTime(t, 60, 'mmm')).toBe('62:03.450') // total minutes
    expect(formatTime(t, 60, 'cc')).toBe('62:03.45')
    expect(formatTime(t, 60, 'd')).toBe('62:03.4')
    expect(formatTime(t, 60, 's')).toBe('62:03')
    expect(formatTime(t, 60, 'hmmm')).toBe('1:02:03.450')
    expect(formatTime(t, 60, 'hcc')).toBe('1:02:03.45')
    expect(formatTime(t, 60, 'hd')).toBe('1:02:03.4')
    expect(formatTime(t, 60, 'hs')).toBe('1:02:03')
    expect(formatTime(t, 60, 'ssmmm')).toBe('3723.450')
    expect(formatTime(t, 60, 'sscc')).toBe('3723.45')
    expect(formatTime(t, 60, 'ssd')).toBe('3723.4')
  })
  it('renders zero at the origin', () => { expect(formatTime(0, 60, 'mmm')).toBe('0:00.000') })
  it('keeps digits tabular across the grid', () => {
    // 60fps grid: 000, 017, 033… milliseconds never skip a digit position
    expect(formatTime(17, 60, 'mmm')).toBe('0:00.017')
    expect(formatTime(33, 60, 'mmm')).toBe('0:00.033')
  })
})