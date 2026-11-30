// M3 select over @material/web.
//
// React glue recipes (all discovered in the spike, all load-bearing):
//   #1 value enters by ref effect;
//   #2 option labels are SLOTTED light DOM (<div slot="headline">) — the
//      component has no `headline` attribute;
//   #3 displayText is set by ref callback so the closed field has a label;
//   #4 the value is re-driven next tick (el.select(value)) because the
//      component reads displayText during its own first update, which a
//      React-driven value set at mount is too early for.
import { useEffect, useRef } from 'react'
import '@material/web/select/outlined-select.js'
// outlined-select.js does NOT import the option element: without this side
// effect the browser renders md-select-option as an unknown element (no
// md-menu-item marker, no menu.items, empty closed-field label).
import '@material/web/select/select-option.js'

type SelectEl = HTMLElement & { value?: string; select(value: string): void }
type OptionEl = HTMLElement & { value?: string; selected?: boolean; displayText?: string }

export interface SelectOption {
  value: string
  label: string
}

export interface SelectProps {
  label: string
  value: string
  onValue: (value: string) => void
  options: readonly SelectOption[]
  id?: string
}

export function Select({ label, value, onValue, options, id }: SelectProps) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current as SelectEl | null
    if (!el) return
    if (el.value !== value) el.value = value
    const t = setTimeout(() => {
      try { el.select(value) } catch { /* keep last good state */ }
    }, 0)
    return () => clearTimeout(t)
  }, [value])
  return (
    <md-outlined-select
      ref={ref}
      label={label}
      id={id}
      onChange={(e) => onValue((e.target as SelectEl).value ?? '')}
    >
      {options.map((o) => (
        <md-select-option
          key={o.value}
          ref={(el) => {
            if (!el) return
            const opt = el as OptionEl
            // Properties, not attributes: the component's value/selected drive
            // option matching and the closed-field label, and custom-element
            // attribute replay is not something to rely on (happy-dom skips
            // it entirely; the browser only sometimes matches).
            opt.value = o.value
            opt.selected = o.value === value
            opt.displayText = o.label
          }}
        >
          <div slot="headline">{o.label}</div>
        </md-select-option>
      ))}
    </md-outlined-select>
  )
}