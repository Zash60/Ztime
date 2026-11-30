import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

// Every md-sys-color role the installed @material/web components consume.
// A partial token set is the "menu opens white with light text" failure the
// spike hit — this test is the regression gate.
const ROLES = [
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'surface', 'surface-dim', 'surface-bright', 'surface-container-lowest',
  'surface-container-low', 'surface-container', 'surface-container-high',
  'surface-container-highest', 'on-surface', 'on-surface-variant', 'outline',
  'outline-variant', 'inverse-surface', 'inverse-on-surface', 'inverse-primary',
  'scrim', 'shadow',
]

describe('tokens.css', () => {
  it('defines every md-sys-color role the components consume', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    const missing = ROLES.filter((r) => !css.includes(`--md-sys-color-${r}:`))
    expect(missing).toEqual([])
  })

  it('seeds the cobalt ramp from the approved identity', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    expect(css).toContain('--md-sys-color-primary: #adc9f7')
    expect(css).toContain('--md-sys-color-on-primary: #0a3058')
    expect(css).toContain('--md-sys-color-primary-container: #284777')
    expect(css).toContain('--md-sys-color-on-primary-container: #d6e3ff')
  })

  it('keeps the dark neutral surfaces of the Rig identity', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    expect(css).toContain('--md-sys-color-surface: #15120b')
    expect(css).toContain('--md-sys-color-on-surface: #eae1d3')
  })

  it('declares the M3 motion easings', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    expect(css).toContain('--md-sys-motion-easing-emphasized')
  })
})