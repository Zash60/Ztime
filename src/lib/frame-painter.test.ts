import { describe, it, expect, vi, afterEach } from 'vitest'
import { createFramePainter, ensureFont, cssFamilyFor } from './frame-painter'

function fakeCtx() {
  const calls: Record<string, unknown[][]> = {}
  const rec = (name: string) => (...args: unknown[]) => { (calls[name] ||= []).push(args) }
  return {
    calls,
    font: '', textAlign: '', textBaseline: '', fillStyle: '',
    fillRect: rec('fillRect'), fillText: rec('fillText'), clearRect: rec('clearRect'),
  } as unknown as CanvasRenderingContext2D & { calls: Record<string, unknown[][]> }
}

function fakeCanvas(ctx: CanvasRenderingContext2D, width = 1920, height = 1080) {
  return { width, height, getContext: () => ctx } as unknown as HTMLCanvasElement
}

describe('cssFamilyFor', () => {
  it('resolves vendored faces to their quoted cssFamily', () => {
    expect(cssFamilyFor('JetBrains Mono')).toBe("'JetBrains Mono', monospace")
  })
  it('falls back to quoted-family-plus-monospace for unknown faces', () => {
    expect(cssFamilyFor('Some Custom')).toBe("'Some Custom', monospace")
  })
  it('ends in the generic monospace fallback for the system entry', () => {
    expect(cssFamilyFor('monospace')).toBe('monospace')
  })
})

describe('createFramePainter', () => {
  it('paints the formatted time centered with the chosen font', () => {
    const ctx = fakeCtx()
    const paint = createFramePainter(fakeCanvas(ctx), {
      background: '#000000',
      font: { family: 'JetBrains Mono', size: 180, color: '#ffffff' },
      format: 'mmm',
    })
    paint(60_000, 60)
    expect(ctx.font).toBe("180px 'JetBrains Mono', monospace")
    expect(ctx.textAlign).toBe('center')
    expect(ctx.textBaseline).toBe('middle')
    expect(ctx.calls.fillRect[0]).toEqual([0, 0, 1920, 1080])
    expect(ctx.calls.fillText[0][0]).toBe('1:00.000')
    expect(ctx.calls.fillText[0][1]).toBe(960)
    expect(ctx.calls.fillText[0][2]).toBe(540)
  })

  it('clears instead of filling for transparent backgrounds', () => {
    const ctx = fakeCtx()
    createFramePainter(fakeCanvas(ctx, 100, 100), {
      background: 'transparent',
      font: { family: 'x', size: 10, color: '#fff' },
      format: 'mmm',
    })(0, 60)
    expect(ctx.calls.clearRect).toEqual([[0, 0, 100, 100]])
    expect(ctx.calls.fillRect).toBeUndefined()
  })

  it('paints only fillRect + fillText per frame after hoisting state', () => {
    const ctx = fakeCtx()
    const paint = createFramePainter(fakeCanvas(ctx), {
      background: '#ff0000',
      font: { family: 'JetBrains Mono', size: 90, color: '#00ff00' },
      format: 'ssmmm',
    })
    paint(0, 30)
    paint(33, 30)
    expect(ctx.calls.fillText).toEqual([['0.000', 960, 540], ['0.033', 960, 540]])
    expect(ctx.calls.fillRect).toHaveLength(2)
  })
})

describe('ensureFont', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('no-ops when the Font Loading API is unavailable', async () => {
    vi.stubGlobal('document', { fonts: undefined })
    await expect(ensureFont({ family: 'x', size: 10 })).resolves.toBeUndefined()
  })

  it('asks document.fonts for the quoted family and digit sample', async () => {
    const load = vi.fn().mockResolvedValue([])
    vi.stubGlobal('document', { fonts: { load } })
    await ensureFont({ family: 'JetBrains Mono', size: 180 })
    expect(load).toHaveBeenCalledWith('180px "JetBrains Mono"', '0123456789:,.')
  })

  it('swallows load failures and resolves quietly', async () => {
    const load = vi.fn().mockRejectedValue(new Error('nope'))
    vi.stubGlobal('document', { fonts: { load } })
    await expect(ensureFont({ family: 'x', size: 10 })).resolves.toBeUndefined()
  })
})
