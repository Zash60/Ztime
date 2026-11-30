import { renderHook, act } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { useTimerConfig } from './useTimerConfig'

describe('useTimerConfig', () => {
  it('keeps edits in one config object', () => {
    const { result } = renderHook(() => useTimerConfig())
    act(() => result.current.set({ fps: 30 }))
    expect(result.current.config.fps).toBe(30)
    expect(result.current.config.format).toBe('mmm')
  })

  it('validates as you type', () => {
    const { result } = renderHook(() => useTimerConfig())
    act(() => result.current.set({ finalTimeMs: NaN }))
    expect(result.current.validation.ok).toBe(false)
    expect(result.current.validation.fields.finalTime).toBe('Use minutes, seconds, milliseconds — e.g. 01:00.000.')
  })

  it('reparses the raw final time when the text changes', () => {
    const { result } = renderHook(() => useTimerConfig())
    act(() => result.current.set({ finalTime: '1:02:03.456', finalTimeMs: 3_723_456 }))
    expect(result.current.config.finalTimeMs).toBe(3_723_456)
    expect(result.current.config.finalTime).toBe('1:02:03.456')
  })
})
