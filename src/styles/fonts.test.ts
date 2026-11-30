import { existsSync, readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { FONT_FAMILIES } from '../lib/fonts'

const CSS = readFileSync('src/styles/fonts/fonts.css', 'utf8')
const REMOVED = [
  ['Roboto Mono', 'roboto-mono-latin-400-normal.woff2', 'roboto-mono-LICENSE'],
  ['Noto Sans Mono', 'noto-sans-mono-latin-400-normal.woff2', 'noto-sans-mono-LICENSE'],
  ['Overpass Mono', 'overpass-mono-latin-400-normal.woff2', 'overpass-mono-LICENSE'],
  ['Cousine', 'cousine-latin-400-normal.woff2', 'cousine-LICENSE'],
  ['Kode Mono', 'kode-mono-latin-400-normal.woff2', 'kode-mono-LICENSE'],
  ['Sometype Mono', 'sometype-mono-latin-400-normal.woff2', 'sometype-mono-LICENSE'],
] as const

describe('vendored font assets', () => {
  it('resolves a woff2 and @font-face for every catalog family', () => {
    for (const family of FONT_FAMILIES.filter((f) => f.cssFamily !== 'monospace')) {
      expect(CSS).toContain(`font-family: '${family.value}';`)
      const match = CSS.match(
        new RegExp(`@font-face\\s*{[^}]*font-family: '${family.value}'[^}]*src: url\\('\\./([^']+)'`),
      )
      expect(match?.[1], `woff2 url for ${family.value}`).toBeTruthy()
      expect(existsSync(`src/styles/fonts/${match![1]}`), `asset ${match![1]}`).toBe(true)
    }
  })

  it('leaves no CSS, woff2, or license behind for removed families', () => {
    for (const [family, asset, license] of REMOVED) {
      expect(CSS).not.toContain(`font-family: '${family}';`)
      expect(existsSync(`src/styles/fonts/${asset}`)).toBe(false)
      expect(existsSync(`fonts/${license}`)).toBe(false)
    }
  })
})
