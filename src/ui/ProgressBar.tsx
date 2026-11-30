// M3 linear progress over @material/web.
// value is 0–100 percent; the element's min is 0 and max is 100.
import { useEffect, useRef } from 'react'
import '@material/web/progress/linear-progress.js'

type ProgressEl = HTMLElement & { value?: number; max?: number }

export interface ProgressBarProps {
  value: number
}

export function ProgressBar({ value }: ProgressBarProps) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current as ProgressEl | null
    if (!el) return
    el.max = 100
    el.value = Math.max(0, Math.min(100, Math.round(value)))
  }, [value])
  return (
    <md-linear-progress
      ref={ref}
      aria-label="Video generation progress"
    />
  )
}