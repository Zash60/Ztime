// M3 filled button over @material/web (the primary action; cobalt-on-dark).
import type { ReactNode } from 'react'
import '@material/web/button/filled-button.js'

export interface ButtonProps {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
}

export function Button({ children, onClick, disabled }: ButtonProps) {
  return (
    <md-filled-button onClick={onClick} disabled={disabled || undefined}>
      {children}
    </md-filled-button>
  )
}