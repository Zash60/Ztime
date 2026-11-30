// JSX typings for the @material/web custom elements used by src/ui/.
// @material/web ships no React JSX augmentation, so the elements are declared
// here. The components under src/ui/ drive them imperatively (value/selected/
// displayText as properties), so the attribute surface stays permissive.
import type { HTMLAttributes, Ref } from 'react'

type MdElementProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement>
  [attribute: string]: unknown
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'md-outlined-text-field': MdElementProps
      'md-outlined-select': MdElementProps
      'md-select-option': MdElementProps
      'md-switch': MdElementProps
      'md-filled-button': MdElementProps
      'md-linear-progress': MdElementProps
    }
  }
}

export {}
