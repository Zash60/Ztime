import { render, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { Monitor } from './Monitor'
import { DEFAULT_CONFIG } from '../lib/config'

const paintSpy = vi.hoisted(() => vi.fn())
vi.mock('../lib/frame-painter', () => ({
  createFramePainter: vi.fn(() => paintSpy),
  ensureFont: vi.fn(() => Promise.resolve()),
}))

describe('Monitor', () => {
  it('draws the current config after fonts are ready', async () => {
    render(<Monitor config={DEFAULT_CONFIG} timeMs={1000} />)
    await waitFor(() => expect(paintSpy).toHaveBeenCalledWith(1000, 60))
  })

  it('sizes the canvas to the real output resolution', async () => {
    const { container } = render(<Monitor config={{ ...DEFAULT_CONFIG, width: 1280, height: 720 }} />)
    const canvas = container.querySelector('canvas')!
    expect(canvas.width).toBe(1280)
    expect(canvas.height).toBe(720)
  })

  it('labels the preview for screen readers with the formatted time', () => {
    const { getByRole } = render(<Monitor config={DEFAULT_CONFIG} />)
    const img = getByRole('img')
    expect(img.getAttribute('aria-label')).toContain('0:00.000')
    expect(img.getAttribute('aria-label')).toContain('1920 by 1080')
  })

  it('captions the monitor with dimensions and background', () => {
    const { container } = render(<Monitor config={DEFAULT_CONFIG} />)
    expect(container.querySelector('figcaption')?.textContent).toBe('1920×1080 · #000000')
  })
})
