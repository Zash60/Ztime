import { render, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TextField, Select, Switch } from './index'

// The @material/web custom elements expose imperative APIs these tests assert
// on (the React glue recipes the spike discovered).
type OptionEl = HTMLElement & { displayText?: string; value?: string; selected?: boolean }
type SwitchEl = HTMLElement & { selected?: boolean }

describe('TextField', () => {
  it('round-trips value through input events', () => {
    const onValue = vi.fn()
    const { container } = render(<TextField label="Final time" value="01:00.000" onValue={onValue} />)
    const field = container.querySelector('md-outlined-text-field') as HTMLElement & { value: string }
    // Custom elements are imperative: the component owns its value property,
    // so set it directly (testing-library's native-value setter does not
    // apply to custom-element accessors) and dispatch the event the glue
    // listens for.
    field.value = '01:05.000'
    fireEvent.input(field)
    expect(onValue).toHaveBeenCalledWith('01:05.000')
  })
})

describe('Select', () => {
  const options = [
    { value: 'mmm', label: 'M:SS.mmm' },
    { value: 'cc', label: 'M:SS.cc' },
  ]

  // Regression: outlined-select.js does not register md-select-option.
  it('registers both MW elements the closed-field label needs', () => {
    expect(customElements.get('md-outlined-select')).toBeTruthy()
    expect(customElements.get('md-select-option')).toBeTruthy()
  })

  it('labels come from slotted headline, not an attribute', async () => {
    const { container } = render(<Select label="Format" value="mmm" onValue={() => {}} options={options} />)
    await waitFor(() => {
      const opt = container.querySelector('md-select-option') as OptionEl
      expect(opt.querySelector('[slot="headline"]')?.textContent).toBe('M:SS.mmm')
      expect(opt.displayText).toBe('M:SS.mmm') // closed-field label
    })
  })

  // The closed-field label and the change-event value readback depend on
  // the select's internal md-menu receiving the slotted options — happy-dom
  // does not perform slot assignment (verified: shadow slot has 0 nodes), so
  // the menu stays empty under test. Both behaviors are proven in the real
  // browser instead: src/ui/harness.tsx + Task 13's browser verification.
  it('applies value, selected and displayText as properties (the glue contract)', async () => {
    const { container } = render(<Select label="Format" value="cc" onValue={() => {}} options={options} />)
    await waitFor(() => {
      const opts = [...container.querySelectorAll('md-select-option')] as OptionEl[]
      expect(opts.map((o) => o.value)).toEqual(['mmm', 'cc'])
      expect(opts.map((o) => o.selected)).toEqual([false, true])
      expect(opts.map((o) => o.displayText)).toEqual(['M:SS.mmm', 'M:SS.cc'])
    })
  })
})

describe('Switch', () => {
  it('round-trips the selected property', () => {
    const onChange = vi.fn()
    const { container } = render(<Switch checked={false} onChange={onChange} label="Stream to disk" />)
    const sw = container.querySelector('md-switch') as SwitchEl
    fireEvent.change(sw, { target: { selected: true } })
    expect(onChange).toHaveBeenCalledWith(true)
  })

  // Regression: clicking anywhere inside the row must not implicitly toggle
  // the switch — only the switch itself may change state. A native <label>
  // wrapper would activate the wrapped control on every click inside it.
  it('toggles only from the switch itself, not from the label text', () => {
    const onChange = vi.fn()
    const { container } = render(<Switch checked={false} onChange={onChange} label="Stream to disk" />)
    const row = container.querySelector('.rig-switch-row')
    expect(row?.tagName).not.toBe('LABEL')
    const sw = container.querySelector('md-switch') as SwitchEl
    const labelText = container.querySelector('.rig-switch-label')
    fireEvent.click(labelText!)
    expect(onChange).not.toHaveBeenCalled()
    expect(sw.selected).toBe(false)
  })
})