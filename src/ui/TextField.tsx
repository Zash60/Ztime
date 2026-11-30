// M3 text field over @material/web.
//
// React glue recipe #1: custom elements are imperative — `value` is pushed
// through a ref effect, and read back from the native 'input' event.
import { useEffect, useRef } from 'react'
import '@material/web/textfield/outlined-text-field.js'

type El = HTMLElement & { value?: string }

export interface TextFieldProps {
  label: string
  value: string
  onValue: (value: string) => void
  type?: string
  id?: string
  supportingText?: string
}

export function TextField({ label, value, onValue, type = 'text', id, supportingText }: TextFieldProps) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current as El | null
    if (el && el.value !== value) el.value = value
  }, [value])
  return (
    <md-outlined-text-field
      ref={ref}
      label={label}
      type={type}
      id={id}
      supporting-text={supportingText}
      onInput={(e) => onValue((e.target as El).value ?? '')}
    />
  )
}