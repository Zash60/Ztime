import { render, fireEvent, screen } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { ConfigPanel } from './ConfigPanel'
import { DEFAULT_CONFIG, type TimerConfig } from '../lib/config'
import { estimate } from '../lib/frame-plan'

const set = vi.fn()

function renderPanel(overrides: Partial<React.ComponentProps<typeof ConfigPanel>> = {}, config: TimerConfig = DEFAULT_CONFIG) {
  return render(
    <ConfigPanel
      config={config}
      set={set}
      validation={{ ok: true, fields: {}, summary: '' }}
      onGenerate={vi.fn()}
      onCancel={vi.fn()}
      generating={false}
      estimate={estimate(config)}
      {...overrides}
    />,
  )
}

afterEach(() => {
  set.mockClear()
  // happy-dom has no showSaveFilePicker by default; restore explicitly in
  // case a test installed one.
  Reflect.deleteProperty(window, 'showSaveFilePicker')
})

describe('ConfigPanel', () => {
  it('shows the live format example beside the format select', () => {
    renderPanel({}, { ...DEFAULT_CONFIG, finalTimeMs: 60_000 })
    expect(screen.getByText('Looks like this on the timer: 1:00.000')).toBeTruthy()
  })

  it('invites a valid final time when the config is invalid', () => {
    renderPanel({}, { ...DEFAULT_CONFIG, finalTimeMs: NaN })
    expect(screen.getByText('Type a valid final time to preview the format.')).toBeTruthy()
  })

  it('hides the stream toggle when the File System Access API is missing', () => {
    Reflect.deleteProperty(window, 'showSaveFilePicker')
    renderPanel()
    expect(screen.queryByText('Stream to disk')).toBeNull()
  })

  it('shows the stream toggle where showSaveFilePicker exists', () => {
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: vi.fn() })
    renderPanel({}, { ...DEFAULT_CONFIG, saveToDisk: true })
    expect(screen.getByText('Stream to disk')).toBeTruthy()
  })

  it('shows the field error copy from validation', () => {
    const validation = {
      ok: false,
      fields: { finalTime: 'Use minutes, seconds, milliseconds — e.g. 01:00.000.' },
      summary: 'Final time must be valid (MM:SS.mmm) and greater than 0',
    }
    renderPanel({ validation })
    expect(screen.getByText(validation.fields.finalTime!)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain(validation.summary)
  })

  it('renders the frame estimate with its warning', () => {
    renderPanel({
      estimate: { frames: 3661, seconds: 61, warning: ' — big render: keep this tab in front until it finishes.' },
    })
    expect(screen.getByText(/3661 frames · 61s video — big render/)).toBeTruthy()
  })

  it('wires the Generate and Cancel actions', () => {
    const onGenerate = vi.fn()
    const onCancel = vi.fn()
    const { container } = renderPanel({ onGenerate, onCancel }, { ...DEFAULT_CONFIG, finalTimeMs: 60_000 })
    const buttons = container.querySelectorAll('md-filled-button')
    fireEvent.click(buttons[0])
    expect(onGenerate).toHaveBeenCalled()
    fireEvent.click(buttons[1])
    expect(onCancel).toHaveBeenCalled()
  })

  it('reports field edits through set()', () => {
    const { container } = renderPanel()
    const field = container.querySelector('md-outlined-text-field')! as HTMLElement & { value: string }
    field.value = '01:05.000'
    fireEvent.input(field)
    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      finalTime: '01:05.000',
      finalTimeMs: 65_000,
    }))
  })

  it('disables Generate while generating', () => {
    const { container } = renderPanel({ generating: true })
    expect(container.querySelector('md-filled-button')?.hasAttribute('disabled')).toBe(true)
  })
})
