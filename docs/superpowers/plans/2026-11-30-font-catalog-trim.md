# Font Catalog Trim Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce Ztime's vendored timer fonts from 26 to 20 by removing six look-alike families, with no replacements and no timer-behavior changes.

**Architecture:** The catalog in `src/lib/fonts.ts` stays the single source of truth for the M3 select. CSS `@font-face` rules, woff2 assets, license files, attribution, and README are trimmed to match. Tests pin the exact 21-entry catalog (20 vendored + system fallback) and asset/documentation consistency; the browser verifies the live picker and preview.

**Tech Stack:** Vite · React 19 · TypeScript strict · Vitest · @material/web 2.5 · Fontsource 5.3.0 latin 400 woff2 · Node `fs` in tests

**Spec:** `docs/superpowers/specs/2026-11-30-font-catalog-trim-design.md` — read with this plan.

## Global Constraints

- Vendored faces are Fontsource 5.3.0, latin subset, weight 400, woff2.
- Keep 20 vendored faces + `monospace` system fallback = `FONT_FAMILIES.length === 21`.
- `FONT_FAMILIES[0].value === 'JetBrains Mono'` (default config unchanged); `FONT_FAMILIES[20].cssFamily === 'monospace'`.
- Remaining families keep their current relative order.
- Every remaining face is monospaced/tabular; no proportional face may be added.
- All kept font licenses (OFL 1.1 / Ubuntu Font Licence 1.0) stay in `fonts/`; no runtime CDN.
- Vite serves built assets under base `/Ztime/`.

## Review Focus

1. A removed family still appears in the picker or can become the export font → Task 1 asserts exact absence and exact kept order.
2. CSS still references a removed woff2 (404 or dead payload) → Task 2 asserts no `@font-face` for removed families and no matching asset.
3. A kept family loses its `@font-face` or woff2 → Task 2 resolves every catalog URL on disk.
4. Docs still claim 26 fonts / list removed names → Task 2 checks README and `fonts/ATTRIBUTION.md`.
5. Default export changes despite the catalog trim → Task 3 verifies the picker starts on JetBrains Mono and the export still paints tabular digits.

---

### Task 1: Trim the catalog and pin the exact list

**Files:**
- Modify: `src/lib/fonts.ts`
- Modify: `src/lib/config.test.ts`

**Interfaces:**
- Consumes: `FONT_FAMILIES: readonly FontFamilyEntry[]` from `src/lib/fonts.ts`; existing `config.test.ts` count assertions.
- Produces: a 21-entry `FONT_FAMILIES` (20 vendored + system fallback) with JetBrains Mono first and `monospace` last; no exported function signatures change.

- [ ] **Step 1: Write the failing test**

Replace the `FONT_FAMILIES` block in `src/lib/config.test.ts` with:

```ts
const REMOVED_FONTS = [
  'Roboto Mono', 'Noto Sans Mono', 'Overpass Mono',
  'Cousine', 'Kode Mono', 'Sometype Mono',
] as const

const KEPT_FONTS = [
  'JetBrains Mono', 'Space Mono', 'Share Tech Mono', 'Ubuntu Mono',
  'Cascadia Code', 'VT323', 'IBM Plex Mono', 'Source Code Pro',
  'Fira Code', 'Inconsolata', 'PT Mono', 'DM Mono', 'Anonymous Pro',
  'Cutive Mono', 'Red Hat Mono', 'Azeret Mono', 'Martian Mono',
  'Spline Sans Mono', 'B612 Mono', 'Fragment Mono', 'System monospace',
] as const

describe('FONT_FAMILIES', () => {
  it('ships the 20 vendored faces + system fallback in the chosen order', () => {
    expect(FONT_FAMILIES.map((f) => f.label)).toEqual([...KEPT_FONTS])
    expect(FONT_FAMILIES).toHaveLength(21)
    expect(FONT_FAMILIES[0].value).toBe('JetBrains Mono')
    expect(FONT_FAMILIES[20].cssFamily).toBe('monospace')
  })

  it('does not offer the removed look-alike faces', () => {
    for (const name of REMOVED_FONTS) {
      expect(FONT_FAMILIES.some((f) => f.value === name)).toBe(false)
    }
  })

  it('quotes every vendored family for cssFamily use', () => {
    expect(FONT_FAMILIES[0].cssFamily).toBe("'JetBrains Mono', monospace")
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/lib/config.test.ts`
Expected: FAIL, because `FONT_FAMILIES` still has 27 entries and includes the six removed names.

- [ ] **Step 3: Remove the six entries from `src/lib/fonts.ts`**

Delete exactly these entries: `Roboto Mono`, `Noto Sans Mono`, `Overpass Mono`, `Cousine`, `Kode Mono`, `Sometype Mono`. Do not reorder the remaining entries.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/lib/config.test.ts`
Expected: PASS (the three `FONT_FAMILIES` tests plus the existing parse/validate tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/fonts.ts src/lib/config.test.ts
git commit -m "feat: trim the vendored font catalog to 20 faces"
```

### Task 2: Remove font assets, CSS, licenses, and documentation

**Files:**
- Create: `src/styles/fonts.test.ts`
- Modify: `src/styles/fonts/fonts.css`, `fonts/ATTRIBUTION.md`, `README.md`
- Delete: six woff2 files and six license files listed below

**Interfaces:**
- Consumes: the 21-entry `FONT_FAMILIES` produced by Task 1.
- Produces: CSS/asset/docs consistent with the catalog; `src/styles/fonts.test.ts` as the regression gate.

- [ ] **Step 1: Write the failing consistency test**

Create `src/styles/fonts.test.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { FONT_FAMILIES } from '../lib/fonts'

const CSS = readFileSync('src/styles/fonts/fonts.css', 'utf8')
const README = readFileSync('README.md', 'utf8')
const ATTRIBUTION = readFileSync('fonts/ATTRIBUTION.md', 'utf8')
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
      expect(ATTRIBUTION).not.toContain(family)
      expect(README).not.toContain(family)
    }
  })

  it('documents 20 vendored faces, not 26', () => {
    expect(README).toContain('20 vendored monospace fonts')
    expect(ATTRIBUTION).toContain('All twenty are')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/styles/fonts.test.ts`
Expected: FAIL, because the CSS, woff2 files, licenses and docs still contain the removed families.

- [ ] **Step 3: Remove CSS rules, assets, and licenses**

Delete the six `@font-face` blocks for the removed families from `src/styles/fonts/fonts.css`; delete their six woff2 files from `src/styles/fonts/`; delete their six license files from `fonts/`. Keep `fonts/VERSIONS` at `5.3.0 (fontsource)` unchanged.

- [ ] **Step 4: Update the documentation**

In `README.md`, change `**26 vendored monospace fonts**` to `**20 vendored monospace fonts**` and delete the six removed family names from that feature bullet.

In `fonts/ATTRIBUTION.md`, delete the six batch-2 table rows and change the batch-2 sentence `All twenty are` to `All fourteen are`.

- [ ] **Step 5: Run the test and build to verify**

Run: `npm test -- src/styles/fonts.test.ts && npm run build`
Expected: PASS; `dist/assets/` contains 20 hashed woff2 files, no removed-family filenames.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: drop redundant font assets, CSS, licenses and docs"
```

### Task 3: Full suite, browser check, and finish

**Files:**
- No source changes expected.

**Interfaces:**
- Consumes: the 21-entry catalog and trimmed assets from Tasks 1–2.

- [ ] **Step 1: Run the full suite and production build**

Run: `npm test && npm run build`
Expected: all tests pass (16 files, 100+ tests), no TypeScript errors, build succeeds.

- [ ] **Step 2: Browser verification**

Run `npm run dev`, open the app, and check:
- the Typography font select has exactly 21 options;
- its closed field reads `JetBrains Mono` on first load;
- the monitor paints `0:00.000` with tabular digits and no fallback-font flash;
- the browser Network tab shows no 404 for any woff2;
- selecting `Syne Mono` (or another remaining face) updates the preview and still shows evenly-spaced digits.

- [ ] **Step 3: Commit any verification note**

If the browser check found no issues, no commit is needed. If it found a problem, fix it in the owning task's files, rerun that task's tests, and commit separately.

## Self-review

1. **Spec coverage:** 20-face trim (Tasks 1–2), no replacements (Global Constraints), default/order/tabular guarantees (Task 1 + Task 3), asset/license/docs cleanup (Task 2), browser proof (Task 3). All spec touches are assigned.
2. **Step scan:** Each step is one action with a checkable result; tests use exact family names and counts from the design.
3. **Type consistency:** Only `FONT_FAMILIES` and existing file paths are referenced; no new signatures introduced.
4. **Review Focus:** Removed picker entries, dead CSS/assets, missing kept assets, stale docs, and default-export regression are each pinned in Task 1, Task 2, or Task 3.
5. **Proportion:** The plan is shorter than the implementation it describes and contains no algorithm transcripts; all code blocks are tests or exact check commands.
