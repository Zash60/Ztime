// M3 switch over @material/web.
//
// React glue recipe #1 again: `selected` enters by ref effect and leaves
// through the 'change' event.
import { useEffect, useRef } from 'react'
import '@material/web/switch/switch.js'

type SwitchEl = HTMLElement & { selected?: boolean }

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  supportingText?: string
}

export function Switch({ checked, onChange, label, supportingText }: SwitchProps) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current as SwitchEl | null
    if (el && el.selected !== checked) el.selected = checked
  }, [checked])
  return (
    <label className="rig-switch-row">
      <md-switch
        ref={ref}
        onChange={(e) => onChange((e.target as SwitchEl).selected ?? false)}
      />
      <span className="rig-switch-label">
        {label}
        {supportingText ? <small>{supportingText}</small> : null}
      </span>
    </label>
  )
}