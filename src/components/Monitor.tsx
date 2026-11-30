// Live preview monitor — React port of js/preview.js.
// The canvas is sized to the REAL output resolution (the encode uses the
// same canvas), and painting waits for ensureFont so the preview never
// flashes a fallback font. happy-dom has no 2D context; there the paint is
// skipped quietly (the real browser always has one).
import { useEffect, useRef } from 'react'
import { createFramePainter, ensureFont, type FramePainter } from '../lib/frame-painter'
import { formatTime } from '../lib/timer'
import type { TimerConfig } from '../lib/config'

export interface MonitorProps {
  config: TimerConfig
  timeMs?: number
}

export function Monitor({ config, timeMs = 0 }: MonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { fps, width, height, background, font, format } = config
  const label = formatTime(timeMs, fps, format)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = width
    canvas.height = height
    let paint: FramePainter
    try {
      paint = createFramePainter(canvas, { background, font, format })
    } catch {
      return // no 2D context available (test DOM) — nothing to paint
    }
    let cancelled = false
    // Never paint before the font is ready: no fallback-font flash.
    void ensureFont(font).then(() => {
      if (!cancelled) paint(timeMs, fps)
    })
    return () => { cancelled = true }
  }, [width, height, background, font.family, font.size, font.color, format, fps, timeMs])

  return (
    <figure className="rig-monitor">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Timer preview showing ${label} at ${width} by ${height} pixels`}
      />
      <figcaption className="rig-monitor-caption">{width}×{height} · {background}</figcaption>
    </figure>
  )
}
