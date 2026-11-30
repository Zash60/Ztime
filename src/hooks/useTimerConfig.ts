// Single source of truth for the timer config. Set() merges a patch into
// the same config object the preview, estimate and generator all consume;
// validation is derived on every render (no separate validation state).
import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_CONFIG, validateConfig, type TimerConfig } from '../lib/config'

export interface UseTimerConfig {
  config: TimerConfig
  set(patch: Partial<TimerConfig>): void
  setFont(patch: Partial<TimerConfig['font']>): void
  validation: ReturnType<typeof validateConfig>
}

export function useTimerConfig(): UseTimerConfig {
  const [config, setConfig] = useState<TimerConfig>(DEFAULT_CONFIG)
  const set = useCallback((patch: Partial<TimerConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }, [])
  const setFont = useCallback((patch: Partial<TimerConfig['font']>) => {
    setConfig((prev) => ({ ...prev, font: { ...prev.font, ...patch } }))
  }, [])
  const validation = useMemo(() => validateConfig(config), [config])
  return { config, set, setFont, validation }
}
