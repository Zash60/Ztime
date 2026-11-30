// Frame painter — TypeScript port of TimerDisplay.createFramePainter /
// ensureFont from js/timer.js, with one deliberate upgrade: the canvas font
// uses the catalog's quoted `cssFamily` (family + generic monospace
// fallback), so the export can never silently fall back to a proportional
// face mid-render.
import { formatTime, type TimerFormat } from './timer'
import { FONT_FAMILIES } from './fonts'

export interface PainterFont {
  family: string
  size: number
  color: string
}

export interface PainterOptions {
  background: string
  font: PainterFont
  format: TimerFormat
}

export type FramePainter = (timeMs: number, fps: number) => void

// The CSS font-family for a catalog value, quoted and with the generic
// monospace fallback appended (FONT_FAMILIES.cssFamily). Unknown names are
// still quoted so multi-word families parse.
export function cssFamilyFor(family: string): string {
  return FONT_FAMILIES.find((f) => f.value === family)?.cssFamily ?? `'${family}', monospace`
}

// Ensures a timer font is loaded before canvas draws use it — otherwise the
// browser silently substitutes a fallback. Safe no-op without a document
// (Node tests) or when the Font Loading API is unavailable. A failed load
// is swallowed: painting proceeds with whatever font is available.
export async function ensureFont(font: { family: string; size: number }): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.load !== 'function') return
  try {
    await document.fonts.load(`${font.size}px "${font.family}"`, '0123456789:,.')
  } catch { /* fall back to whatever is available */ }
}

// Frame painter: hoists static canvas state (context, font, alignment) once,
// so per-frame work is only fillRect + fillText. Drawing output is identical
// to the old draw() — this is purely fewer state changes per frame.
export function createFramePainter(canvas: HTMLCanvasElement, options: PainterOptions): FramePainter {
  const { width, height } = canvas
  const { background, font, format } = options
  const opaque = background !== 'transparent'
  // NOTE: no `desynchronized: true` — desynchronized canvases let the GPU
  // present a stale front buffer, and hardware encoders snapshot that stale
  // image (frozen/shifted timer on mobile).
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d', { alpha: !opaque })
  } catch {
    ctx = null
  }
  if (!ctx) ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas context unavailable')
  ctx.font = `${font.size}px ${cssFamilyFor(font.family)}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = width / 2
  const cy = height / 2

  return (timeMs, fps) => {
    // Clear and draw background
    if (!opaque) {
      ctx.clearRect(0, 0, width, height)
    } else {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, width, height)
    }

    // Draw timer text
    const text = formatTime(timeMs, fps, format)
    ctx.fillStyle = font.color
    ctx.fillText(text, cx, cy)
  }
}
