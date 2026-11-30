# Ztime — Reconstrução em React — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Reconstruir o site inteiro do Ztime (topo, app, rodapé) em React + Vite + TypeScript, com sistema visual Material 3 (@material/web) na identidade "Rig" e acento cobalto, preservando o motor de vídeo e a promessa offline.

**Architecture:** Lógica pura em `src/lib/` (timer, config, frame-plan, generator com injeção de dependências), componentes React em `src/components/`, camada fina de componentes sobre @material/web em `src/ui/`, worker de encode em `src/workers/` (sessão extraída e testável, adapter fino). Tokens M3 completos em CSS vendado.

**Tech Stack:** Vite · React 19 · TypeScript (strict) · @material/web 2.5 · Vitest · happy-dom · mediabunny vendido · GitHub Pages (base `/Ztime/`)

**Spec:** `docs/superpowers/specs/2026-11-29-react-rebuild-design.md` — ler junto com este plano; o plano argumenta a partir da spec.

## Global Constraints

- Zero CDN em runtime: tudo vendado ou bundled no build.
- 26 fontes monospaced vendadas + fallback de sistema (`FONT_FAMILIES` tem 27 entradas).
- FPS 1–240 (fracionário permitido: 23.976/29.97/59.94); fonte 8–200px; resoluções 1280×720 / 1920×1080 / 3840×2160; fundos #000000 #ffffff #ff0000 #00ff00 #0000ff.
- 11 formatos de timer: `mmm cc d s hmmm hcc hd hs ssmmm sscc ssd` — saída idêntica à atual.
- WebCodecs H.264: Chrome/Edge 94+, Safari 16.4+; Firefox falha na geração mantendo a config, com retry.
- File System Access: só Chrome/Edge; toggle escondido quando a API não existe.
- TypeScript strict; sem `any` em APIs públicas.
- Licenças preservadas: OFL/UFL (fontes), MPL-2.0 (mediabunny).
- Deploy: GitHub Pages, `base: '/Ztime/'`, URL do demo preservada.

## Review Focus

1. **FPS fracionário (23.976/29.97/59.94):** grade de frames e metadado de fps da trilha devem casar com o config — último frame exatamente no final split, sem drift de duração. → Task 4 (testes de grade + trackOptions).
2. **Cancel no meio do encode:** worker e fallback na main-thread precisam abortar sem deixar arquivo parcial, sem vazar writable, e a config do usuário permanece intacta na UI. → Task 11 + Task 13.
3. **Navegador sem WebCodecs H.264:** falha na hora de gerar (não no load), mensagem explica, settings mantidos, retry oferecido. → Task 13 (mapeamento puro do erro).
4. **Fonte ainda não carregada na hora de pintar:** preview/export nunca devem piscar com fonte fallback; falha no carregamento cai silenciosamente. → Task 7.
5. **File System Access:** `AbortError` do picker = cancel silencioso; outro erro do picker = fallback pra memória (nunca bloqueia); API ausente = toggle não renderiza. → Task 12 + Task 14.

---

### Task 1: Scaffold Vite + React + TS + Vitest

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `src/main.tsx`, `src/App.tsx` (placeholder), `src/vite-env.d.ts`, `.github/workflows/` (nada ainda)
- Modify: `.gitignore` (adicionar `node_modules/`, `dist/`)

**Interfaces:**
- Consumes: nada
- Produces: scripts `dev`/`build`/`test`/`preview`; ambiente de teste com `happy-dom`; entry `index.html`

- [x] **Step 1: Scaffold**

```bash
cd /root/Ztime
npm create vite@latest . -- --template react-ts
npm i
npm i -D vitest happy-dom @vitest/coverage-v8
npm i @material/web@2.5.0
```

- [x] **Step 2: Configurar Vitest** em `vite.config.ts`:

```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/Ztime/',
  test: { environment: 'happy-dom', globals: true, include: ['src/**/*.test.{ts,tsx}'] },
})
```

(`@vitejs/plugin-react` e `typescript` vêm do template react-ts; instalar o que faltar.)

- [x] **Step 3: Escrever o smoke test** `src/lib/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
describe('scaffold', () => {
  it('runs tests', () => { expect(1 + 1).toBe(2) })
})
```

- [x] **Step 4: Rodar** — `npm test` → PASS (1 teste).
- [x] **Step 5: Preservar metas do `index.html` atual** — substituir o `<head>` do scaffold pelos metadados do `index.html` atual (charset, viewport, title, description, theme-color, favicon data-URI, canonical, og:*, twitter:*) mantendo `<div id="root">` e o module script `/src/main.tsx`. Nenhum outro markup: o app é 100% React.
- [x] **Step 6: Fixar versões** — `package.json` com versões exatas (sem `^`) para `@material/web` (2.5.0), `react`/`react-dom`, `vitest`, `happy-dom`; `package-lock.json` commitado.
- [x] **Step 7: Capturar o fixture de referência ANTES de qualquer migração** — servir o app atual (`node server.mjs 8898`), gerar no browser um MP4 de 5s @30fps 1920×1080 preto/JetBrains/`M:SS.mmm` e salvar em `docs/superpowers/fixtures/reference-5s-30fps-1080p.mp4` + anotar duração/frames/fps de trilha (`ffprobe` se disponível). Este arquivo é a linha de base da Task 16 e precisa existir antes da deleção do app antigo.
- [x] **Step 8: Rodar build** — `npm run build` → `dist/` gerado sem erro.
- [x] **Step 9: Commit** — `git add -A && git commit -m "chore: scaffold Vite + React + TS + Vitest"`.

### Task 2: `src/lib/timer.ts` — formatação de tempo (puro)

**Files:**
- Create: `src/lib/timer.ts`, `src/lib/timer.test.ts`
- Modify: nenhum

**Interfaces:**
- Consumes: nada
- Produces: `type TimerFormat`; `roundMs(timeMs: number, fps: number): number`; `formatTime(timeMs: number, fps: number, format: TimerFormat): string`

- [x] **Step 1: Escrever os testes que falham** (`src/lib/timer.test.ts`) — portar tabela de casos de `js/timer.js`:

```ts
import { describe, it, expect } from 'vitest'
import { formatTime, roundMs } from './timer'

describe('roundMs', () => {
  it('snaps to the 60fps grid', () => { expect(roundMs(1234, 60)).toBe(1233) })   // 16.667ms grid
  it('snaps to the 29.97 grid', () => { expect(roundMs(1000, 30000 / 1001)).toBe(1001) })
})

describe('formatTime', () => {
  const t = 3723456 // 1:02:03.456
  it('formats all 11 formats', () => {
    expect(formatTime(t, 60, 'mmm')).toBe('1:02:03.456')
    expect(formatTime(t, 60, 'cc')).toBe('1:02:03.45')
    expect(formatTime(t, 60, 'd')).toBe('1:02:03.4')
    expect(formatTime(t, 60, 's')).toBe('1:02:03')
    expect(formatTime(t, 60, 'hmmm')).toBe('1:02:03.456')
    expect(formatTime(t, 60, 'hcc')).toBe('1:02:03.45')
    expect(formatTime(t, 60, 'hd')).toBe('1:02:03.4')
    expect(formatTime(t, 60, 'hs')).toBe('1:02:03')
    expect(formatTime(t, 60, 'ssmmm')).toBe('3723.456')
    expect(formatTime(t, 60, 'sscc')).toBe('3723.45')
    expect(formatTime(t, 60, 'ssd')).toBe('3723.4')
  })
  it('renders zero at the origin', () => { expect(formatTime(0, 60, 'mmm')).toBe('0:00.000') })
  it('keeps digits tabular across the grid', () => {
    // 60fps grid: 000, 017, 033… nunca salta casa decimal
    expect(formatTime(17, 60, 'mmm')).toBe('0:00.017')
    expect(formatTime(33, 60, 'mmm')).toBe('0:00.033')
  })
})
```

- [x] **Step 2: Rodar** — `npm test` → FAIL (módulo inexistente).
- [x] **Step 3: Implementar** `src/lib/timer.ts` — traduzir `js/timer.js` literalmente (`roundMs`, `formatTime`, `TimerFormat`); sem dependência de DOM.
- [x] **Step 4: Rodar** — PASS.
- [x] **Step 5: Commit** — `feat: timer formatting logic`.

### Task 3: `src/lib/config.ts` + `src/lib/fonts.ts` — config e fontes (puro)

**Files:**
- Create: `src/lib/config.ts`, `src/lib/fonts.ts`, `src/lib/config.test.ts`

**Interfaces:**
- Consumes: `TimerFormat` (Task 2)
- Produces: `type TimerConfig`; `parseTime(raw: string): number` (NaN-safe); `validateConfig(c: TimerConfig): { ok: boolean; fields: Partial<Record<'finalTime'|'fps'|'fontSize', string>>; summary: string }`; `DEFAULT_CONFIG: TimerConfig`; `FONT_FAMILIES: readonly { value: string; label: string; cssFamily: string }[]`

- [x] **Step 1: Escrever os testes que falham** — portar de `js/config.js`:

```ts
describe('parseTime', () => {
  it('parses MM:SS.mmm and HH:MM:SS.mmm', () => {
    expect(parseTime('01:00.000')).toBe(60_000)
    expect(parseTime('1:02:03.456')).toBe(3_723_456)
  })
  it('is NaN-safe, never throws', () => {
    expect(parseTime('')).toBeNaN()
    expect(parseTime('abc')).toBeNaN()
    expect(parseTime('1:2:3:4')).toBeNaN()
    expect(parseTime('01:00.0.0')).toBeNaN()
    expect(parseTime('-1:00')).toBeNaN()
  })
})

describe('validateConfig', () => {
  it('accepts the defaults', () => { expect(validateConfig(DEFAULT_CONFIG).ok).toBe(true) })
  it('rejects fps out of 1–240 with the current field copy', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, fps: 0 })
    expect(r.ok).toBe(false)
    expect(r.fields.fps).toBe('Enter 1–240 (30 for most captures, 60 for smooth splits).')
  })
  it('rejects a non-positive final time with the current field copy', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, finalTimeMs: 0 })
    expect(r.fields.finalTime).toBe('Use minutes, seconds, milliseconds — e.g. 01:00.000.')
  })
  it('rejects font size out of 8–200', () => {
    const r = validateConfig({ ...DEFAULT_CONFIG, font: { ...DEFAULT_CONFIG.font, size: 7 } })
    expect(r.fields.fontSize).toBe('Enter 8–200 px.')
  })
})

describe('FONT_FAMILIES', () => {
  it('ships the 26 vendored faces + system fallback', () => {
    expect(FONT_FAMILIES).toHaveLength(27)
    expect(FONT_FAMILIES[0].value).toBe('JetBrains Mono')
    expect(FONT_FAMILIES[26].cssFamily).toBe('monospace')
  })
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — `config.ts`: `parseTime`/`validateConfig` com as mensagens **exatas** de `js/config.js`; `TimerConfig` espelha o que `js/config.js:getConfig` devolvia. `fonts.ts`: os 27 itens de `getFontFamilies()` na ordem atual.
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: config parsing, validation and font catalog`.

### Task 4: `src/lib/frame-plan.ts` — plano de frames e estimates (puro)

**Files:**
- Create: `src/lib/frame-plan.ts`, `src/lib/frame-plan.test.ts`

**Interfaces:**
- Consumes: `TimerConfig` (Task 3)
- Produces: `frameTimes(finalTimeMs: number, fps: number): number[]`; `framePlan(finalTimeMs: number, fps: number): { times: number[]; duration: number }`; `estimate(config: TimerConfig): { frames: number; seconds: number; warning: string }`; `bitrateFor(width: number, height: number, fps: number): number`; `trackOptions(fps: number): { frameRate?: number }`; `encoderSettings(c: TimerConfig): { bitrate: number; frameRate: number | null }`

- [x] **Step 1: Escrever os testes que falham** — portar de `js/generator.js` + warnings de `js/config.js`:

```ts
describe('frameTimes', () => {
  it('starts at 0 and ends exactly on the final split', () => {
    const t = frameTimes(1000, 60)
    expect(t[0]).toBe(0)
    expect(t[t.length - 1]).toBe(1000)
    expect(t).toHaveLength(61)
  })
  it('lands on the 29.97 grid with no drift', () => {
    const fps = 30000 / 1001
    const t = frameTimes(5000, fps)
    const d = 1000 / fps
    expect(t[1]).toBeCloseTo(d, 9)
    expect(t[t.length - 1]).toBe(5000)
  })
  it('handles 1fps and 240fps', () => {
    expect(frameTimes(2000, 1)).toHaveLength(3)
    expect(frameTimes(1000, 240)).toHaveLength(241)
  })
})

describe('trackOptions', () => {
  it('carries integer and standard fractional rates as fps metadata', () => {
    expect(trackOptions(60)).toEqual({ frameRate: 60 })
    expect(trackOptions(30000 / 1001)).toEqual({ frameRate: 30000 / 1001 })
  })
  it('omits fps for arbitrary fractional rates', () => {
    expect(trackOptions(47.3)).toEqual({})
  })
})

describe('bitrateFor / encoderSettings', () => {
  it('scales with pixels and fps, never below the 30fps baseline', () => {
    expect(bitrateFor(1920, 1080, 30)).toBe(518_400)
    expect(bitrateFor(1920, 1080, 60)).toBe(1_036_800)
    expect(bitrateFor(1920, 1080, 10)).toBe(518_400)
  })
  it('reports frameRate null for arbitrary fractional fps', () => {
    expect(encoderSettings({ ...DEFAULT_CONFIG, fps: 47.3 })).toEqual({ bitrate: expect.any(Number), frameRate: null })
  })
})

describe('estimate', () => {
  it('counts frames and warns on big renders, word-for-word', () => {
    const big = estimate({ ...DEFAULT_CONFIG, finalTimeMs: 61_000 })
    expect(big.frames).toBe(3661)
    expect(big.warning).toBe(' — big render: keep this tab in front until it finishes.')
  })
  it('stays quiet on small renders', () => {
    expect(estimate(DEFAULT_CONFIG).warning).toBe('')
  })
})
```

(Aviso de 4K: reproduzir a regra atual de `_estimateIs4k` — `frames > 1800 && resolução 3840` também entra no warning.)

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — traduzir `frameTimes`/`framePlan`/`bitrateFor`/`trackOptions`/`encoderSettings`/`estimate`; `estimate` devolve também o `warning` com o texto atual.
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: frame plan, bitrate and estimate`.

### Task 5: Tokens M3 + CSS base (Rig/cobalto)

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/rig.css`, `src/styles/tokens.test.ts`
- Create: `src/styles/fonts.css` + `src/styles/fonts/*.woff2` (movidos de `fonts/`)
- Create: `public/screenshots/` (movido de `screenshots/`)
- Modify: `src/main.tsx` (importar os três CSS), `.gitignore`

**Interfaces:**
- Consumes: nada
- Produces: classes `.rig-*` (shell, app grid, monitor) e o conjunto completo de `--md-sys-color-*` (tema escuro, cobalto)

- [x] **Step 1: Mover fontes** — `git mv fonts/*.woff2 src/styles/fonts/`; `css/fonts.css` → `src/styles/fonts/fonts.css` com `url()` **relativos** (`./jetbrains-mono-400.woff2`), para o Vite processar/fingerprintar sob o base `/Ztime/`. Os `.txt` de licença e `fonts/ATTRIBUTION.md` **ficam em `fonts/`** (documentação, não asset).
- [x] **Step 2: Escrever o teste que falha** (`src/styles/tokens.test.ts`) — lê `tokens.css` e falha se qualquer papel de cor consumido pelo @material/web estiver indefinido:

```ts
import { readFileSync } from 'node:fs'
const ROLES = ['primary','on-primary','primary-container','on-primary-container',
  'secondary','on-secondary','secondary-container','on-secondary-container',
  'tertiary','on-tertiary','tertiary-container','on-tertiary-container',
  'error','on-error','error-container','on-error-container',
  'surface','surface-dim','surface-bright','surface-container-lowest',
  'surface-container-low','surface-container','surface-container-high',
  'surface-container-highest','on-surface','on-surface-variant','outline',
  'outline-variant','inverse-surface','inverse-on-surface','inverse-primary',
  'scrim','shadow']

it('defines every md-sys-color role the components consume', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8')
  const missing = ROLES.filter((r) => !css.includes(`--md-sys-color-${r}:`))
  expect(missing).toEqual([])
})
```

(Este teste é o que impede a regressão "menu branco com texto claro" do spike.)

- [x] **Step 3: Rodar** → FAIL.
- [x] **Step 4: Implementar** `tokens.css`: `:root` com todos os papéis — cobalto (`primary:#adc9f7; on-primary:#0a3058; primary-container:#284777; on-primary-container:#d6e3ff` — rampa do spike), neutros quentes da spec (`surface:#15120b`, containers `#0f0d07/#211d14/#25211a/#302b21/#3b352a`, `on-surface:#eae1d3`, `on-surface-variant:#cfc4b0`, `outline:#9a8f7c`, `outline-variant:#4c4739`, erro `#ffb4ab4a` padrão M3), mais `--md-sys-shape-*` e `--md-sys-motion-*` (easing emphasized `cubic-bezier(0.2,0,0,1)`).
- [x] **Step 5: Implementar** `rig.css`: reset enxuto, shell (topo/app/rodapé), grid de 2 colunas (config 400px / monitor 1fr) com empilhamento < 900px, moldura do monitor (borda 1px, legenda mono), foco visível cobalto, `::selection`. Zero sombras; zero gradientes.
- [x] **Step 6: `main.tsx`** importa `styles/fonts.css`, `styles/tokens.css`, `styles/rig.css`.
- [x] **Step 7: Rodar testes** → PASS; `npm run build` → OK; conferir em `dist` que os woff2 saíram hasheados e o CSS referencia os hash corretos.
- [x] **Step 8: Verificação no browser** — `npm run dev`, abrir a URL: fundo `#15120b`; foco de tab pinta cobalto; nenhuma sombra em card/botão (inspecionar computed box-shadow); **nenhum 404** de woff2 na aba Network.
- [x] **Step 9: Commit** — `feat: M3 cobalt tokens, Rig base styles, vendored fonts`.

### Task 6: `src/ui/` — componentes React sobre @material/web

**Files:**
- Create: `src/ui/TextField.tsx`, `src/ui/Select.tsx`, `src/ui/Switch.tsx`, `src/ui/Button.tsx`, `src/ui/ProgressBar.tsx`, `src/ui/index.ts`, `src/ui/ui.test.tsx`
- Modify: nenhum

**Interfaces:**
- Consumes: tokens (Task 5)
- Produces: `TextField({ label, value, onValue, type? })`; `Select({ label, value, onValue, options: {value,label}[] })`; `Switch({ checked, onChange, label, supportingText? })`; `Button({ children, onClick })`; `ProgressBar({ value })`

- [x] **Step 1: Escrever os testes que falham** — as quatro receitas de cola do spike, com os componentes MW reais registrados:

```tsx
import { render, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TextField, Select, Switch } from './index'

it('TextField round-trips value through input events', async () => {
  const onValue = vi.fn()
  const { container } = render(<TextField label="Final time" value="01:00.000" onValue={onValue} />)
  const field = container.querySelector('md-outlined-text-field')!
  fireEvent.input(field, { target: { value: '01:05.000' } })
  expect(onValue).toHaveBeenCalledWith('01:05.000')
})

it('Select labels come from slotted headline, not an attribute', async () => {
  const { container } = render(
    <Select label="Format" value="mmm" onValue={() => {}}
      options={[{ value: 'mmm', label: 'M:SS.mmm' }, { value: 'cc', label: 'M:SS.cc' }]} />)
  await waitFor(() => {
    const opt = container.querySelector('md-select-option')!
    expect(opt.querySelector('[slot="headline"]')?.textContent).toBe('M:SS.mmm')
    expect(opt.displayText).toBe('M:SS.mmm')   // closed-field label
  })
})

it('Select shows the selected value in the closed field after a tick', async () => {
  const { container } = render(
    <Select label="Format" value="cc" onValue={() => {}}
      options={[{ value: 'mmm', label: 'M:SS.mmm' }, { value: 'cc', label: 'M:SS.cc' }]} />)
  const sel = container.querySelector('md-outlined-select')!
  await waitFor(() => {
    const label = sel.shadowRoot!.getElementById('label')!
    expect(label.textContent.trim()).toBe('M:SS.cc')
  })
})

it('Select reports changes through the change event', () => {
  const onValue = vi.fn()
  const { container } = render(
    <Select label="Format" value="mmm" onValue={onValue} options={[{ value: 'mmm', label: 'M:SS.mmm' }]} />)
  const sel = container.querySelector('md-outlined-select')!
  fireEvent.change(sel, { target: { value: 'cc' } })
  expect(onValue).toHaveBeenCalledWith('cc')
})

it('Switch round-trips the selected property', () => {
  const onChange = vi.fn()
  const { container } = render(<Switch checked={false} onChange={onChange} label="Stream" />)
  const sw = container.querySelector('md-switch')!
  fireEvent.change(sw, { target: { selected: true } })
  expect(onChange).toHaveBeenCalledWith(true)
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** os cinco componentes seguindo as receitas: `value`/`selected` entram por **ref effect**; `displayText` da option por **ref callback**; headline por **`<div slot="headline">`**; valor reaplicado no tick (`el.select(value)`) em `Select`; todos os eventos `input`/`change` repassados como callbacks tipadas. `ProgressBar` usa `md-linear-progress` com `value` 0–100.
  **Nota de execução:** se happy-dom não conseguir fazer upgrade dos custom elements MW, trocar o ambiente de `ui.test.tsx` por stubs (`customElements.define` de classes mínimas) e adicionar verificação no browser na Task 13 — não enfraquecer os testes das receitas.
- [x] **Step 4: Rodar** → PASS (ou fallback documentado aplicado).
- [x] **Step 5: Commit** — `feat: M3 component layer over @material/web`.

### Task 7: `src/lib/frame-painter.ts` — pintura de frame (puro + canvas)

**Files:**
- Create: `src/lib/frame-painter.ts`, `src/lib/frame-painter.test.ts`

**Interfaces:**
- Consumes: `formatTime` (Task 2)
- Produces: `createFramePainter(canvas: HTMLCanvasElement, opts: { background, font: {family,size,color}, format: TimerFormat }): (timeMs: number, fps: number) => void`; `ensureFont(font: {family: string; size: number}): Promise<void>` (no-op sem `document.fonts`)

- [x] **Step 1: Escrever os testes que falham** — mock de contexto 2D (sem node-canvas):

```ts
function fakeCtx() {
  const calls: Record<string, unknown[]> = {}
  const rec = (name: string) => (...args: unknown[]) => { (calls[name] ||= []).push(args) }
  return { calls,
    font: '', textAlign: '', textBaseline: '', fillStyle: '',
    fillRect: rec('fillRect'), fillText: rec('fillText'), clearRect: rec('clearRect') } as unknown as CanvasRenderingContext2D
}

it('paints the formatted time centered with the chosen font', () => {
  const ctx = fakeCtx()
  const canvas = { width: 1920, height: 1080, getContext: () => ctx } as unknown as HTMLCanvasElement
  const paint = createFramePainter(canvas, { background: '#000000', font: { family: 'JetBrains Mono', size: 180, color: '#ffffff' }, format: 'mmm' })
  paint(60_000, 60)
  expect(ctx.font).toBe('180px "JetBrains Mono", monospace')
  expect(ctx.calls.fillText[0][0]).toBe('1:00.000')
  expect(ctx.calls.fillText[0][1]).toBe(960)
  expect(ctx.calls.fillText[0][2]).toBe(540)
})

it('clears instead of filling for transparent backgrounds', () => {
  const ctx = fakeCtx()
  const canvas = { width: 100, height: 100, getContext: () => ctx } as unknown as HTMLCanvasElement
  createFramePainter(canvas, { background: 'transparent', font: { family: 'x', size: 10, color: '#fff' }, format: 'mmm' })(0, 60)
  expect(ctx.calls.clearRect).toBeTruthy()
  expect(ctx.calls.fillRect).toBeFalsy()
})

it('ensureFont no-ops without document.fonts', async () => {
  await expect(ensureFont({ family: 'x', size: 10 })).resolves.toBeUndefined()
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — portar `createFramePainter`/`ensureFont` de `js/timer.js`; manter os comentários de porquê (sem `desynchronized`, hoist de estado).
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: frame painter with font readiness guard`.

### Task 8: `src/components/Monitor.tsx` — preview ao vivo

**Files:**
- Create: `src/components/Monitor.tsx`, `src/components/Monitor.test.tsx`

**Interfaces:**
- Consumes: `createFramePainter`, `ensureFont` (Task 7); `formatTime` (Task 2); `TimerConfig` (Task 3)
- Produces: `Monitor({ config, timeMs? })` — canvas role=img + legenda mono `L×A · #cor`

- [x] **Step 1: Escrever os testes que falham**:

```tsx
it('draws the current config after fonts are ready', async () => {
  const paintSpy = vi.fn()
  vi.mock('./../lib/frame-painter', () => ({ createFramePainter: () => paintSpy, ensureFont: () => Promise.resolve() }))
  render(<Monitor config={DEFAULT_CONFIG} timeMs={1000} />)
  await waitFor(() => expect(paintSpy).toHaveBeenCalledWith(1000, 60))
})

it('labels the preview for screen readers with the formatted time', () => {
  const { getByRole } = render(<Monitor config={DEFAULT_CONFIG} />)
  expect(getByRole('img').getAttribute('aria-label')).toContain('0:00.000')
  expect(getByRole('img').getAttribute('aria-label')).toContain('1920 by 1080')
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — portar `js/preview.js` para componente controlado: dimensiona o canvas à resolução real, `ensureFont(font).then(paint)` (nunca pinta antes da fonte), legenda `${w}×${h} · ${background}`.
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: live preview monitor`.

### Task 9: `src/workers/encode-session.ts` + `src/lib/muxer.ts` — sessão de encode testável

**Files:**
- Create: `src/workers/encode-session.ts`, `src/lib/muxer.ts`, `src/workers/encode-session.test.ts`, `src/lib/muxer.test.ts`
- Create: `src/vendor/mediabunny.min.mjs` (mover de `vendor/mediabunny/`, com `LICENSE`/`VERSION`)

**Interfaces:**
- Consumes: `encoderSettings` (Task 4)
- Produces: `validateMuxer(mod: unknown): asserts mod is MuxerModule` (lança com a mensagem atual se faltar export); `createEncodeSession(deps: { importMuxer(): Promise<MuxerModule>; post(msg): void }): { init(msg): Promise<void>; frame(msg): Promise<void>; cancel(): Promise<void> }`

- [x] **Step 1: Mover** `git mv vendor/mediabunny/mediabunny.min.mjs src/vendor/` + `LICENSE`/`VERSION` → `src/vendor/mediabunny.LICENSE` etc.
- [x] **Step 2: Escrever os testes que falham**:

```ts
describe('validateMuxer', () => {
  it('throws naming the missing export when the module is incomplete', () => {
    expect(() => validateMuxer({ Output: 1 })).toThrow(/missing Mp4OutputFormat/)
  })
  it('passes a complete module', () => {
    expect(() => validateMuxer({ Output: 1, Mp4OutputFormat: 1, BufferTarget: 1, StreamTarget: 1, VideoSampleSource: 1, VideoSample: 1, Quality: 1 })).not.toThrow()
  })
})

describe('encode session', () => {
  // stub do muxer: grava chamadas, simula target.buffer/finalize/cancel
  const stubMuxer = () => { /* Output/Mp4OutputFormat/BufferTarget/StreamTarget/VideoSampleSource/VideoSample/Quality mínimos, com spies */ }
  const post = vi.fn()

  it('posts ready after init and encodes each frame once', async () => {
    const s = createEncodeSession({ importMuxer: async () => stubMuxer(), post })
    await s.init({ times: [0, 1 / 60], duration: 1 / 60, bitrate: 1e6, frameRate: 60, width: 320, height: 240 })
    expect(post).toHaveBeenCalledWith({ type: 'ready' })
    await s.frame({ index: 0, bitmap: fakeBitmap() })
    await s.frame({ index: 1, bitmap: fakeBitmap() })
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'done', streamed: false }))
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'progress', frame: 2, total: 2 }))
  })

  it('closes every VideoSample it consumes', async () => { /* spy sample.close chamado por frame */ })

  it('aborts the writable and posts cancelled on cancel mid-encode', async () => {
    /* init com saveHandle stub → frame → cancel → writable.abort chamado, post 'cancelled' */
  })

  it('posts error with phase and leaves no writable behind when init fails', async () => {
    /* importMuxer lança → post { type:'error', message, phase:'setup' } */
  })
})
```

- [x] **Step 3: Rodar** → FAIL.
- [x] **Step 4: Implementar** — extrair a lógica de `js/encode-worker.js` para `createEncodeSession` (mesmas mensagens, mesmo protocolo, `releasePartial` em erro/cancel); `mux.ts` com `validateMuxer` + tipo do módulo. Nada de `self`/`document` dentro da sessão.
- [x] **Step 5: Rodar** → PASS.
- [x] **Step 6: Commit** — `feat: testable encode session + muxer validation`.

### Task 10: `src/workers/encode.worker.ts` — adapter fino

**Files:**
- Create: `src/workers/encode.worker.ts`
- Modify: nenhum

**Interfaces:**
- Consumes: `createEncodeSession` (Task 9); muxer via **import estático** de `../vendor/mediabunny.min.mjs`
- Produces: worker módulo (msg protocol idêntico ao atual)

- [x] **Step 1: Implementar** — adapter de ~20 linhas: cria a sessão com `{ importMuxer: () => import('../vendor/mediabunny.min.mjs'), post: (m) => self.postMessage(m) }`, roteia `init`/`frame`/`cancel` do `self.onmessage`, transfere `buffer` no `done` in-memory (como hoje). **Sem `muxerUrl` no init** — o import estático resolve o base path sozinho (some a fragilidade do `document.baseURI`).
- [x] **Step 2: Verificação** — `npm run build` OK; o worker é emitido como chunk separado (inspecionar `dist/assets`).
- [x] **Step 3: Commit** — `feat: encode worker adapter with static muxer import`.

### Task 11: `src/lib/generator.ts` — orquestrador com injeção de dependências

**Files:**
- Create: `src/lib/generator.ts`, `src/lib/generator.test.ts`

**Interfaces:**
- Consumes: Tasks 2,3,4,7,9
- Produces: `type GeneratorDeps = { checkSupport(w,h): Promise<{ok:boolean;reason?:string}>; ensureFont(f): Promise<void>; createFramePainter(c,o): Painter; createImageBitmap(c): Promise<ImageBitmap>; createWorker(): WorkerLike; pickSaveHandle(c): Promise<SaveHandleLike|null>; now(): number }`; `generate(config: TimerConfig, deps: GeneratorDeps, cb: { onProgress?(p: number, d: {frame:number;total:number;timeMs:number}): void; onPhase?(t: string): void }): Promise<{ blob?: Blob; streamed?: boolean; suggestedName: string; timings: Record<string, number> }>`; `cancelledError()`, `unsupportedError(reason)`

- [x] **Step 1: Escrever os testes que falham**:

```ts
describe('generate', () => {
  it('produces a video/mp4 blob via the worker path and reports timings', async () => {
    /* deps com worker fake (respostas ready/progress/frame-done/done com buffer),
       canvas fake via createFramePainter/ createImageBitmap stubs;
       resultado: blob.type 'video/mp4', timings.engine 'worker' */
  })

  it('checks support first and never starts work on an unsupported browser', async () => {
    /* checkSupport ok:false → reject com mensagem 'Cannot generate video: …(WebCodecs H.264 encoding is required)';
       createWorker NÃO chamado */
  })

  it('falls back to the main-thread path when the worker fails during setup', async () => {
    /* worker fake responde error phase 'setup' → caminho main-thread roda e devolve blob */
  })

  it('surfaces a mid-stream failure instead of double-encoding over a partial file', async () => {
    /* saveHandle presente + worker error com phase 'encode' → reject com streamStarted, main-thread NÃO chamado */
  })

  it('cancels quietly mid-encode through both paths', async () => {
    /* deps.cancel disparado após N frames → reject CANCELLED; worker.terminateCalled; writable.abort chamado quando houver handle */
  })

  it('throttles progress to whole percents', async () => {
    /* 3 frames → no máximo 3 chamadas de onProgress, sempre inteiros */
  })
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — portar `VideoGenerator` com as costuras de `js/generator.js` explicitadas: `generate()` = gate de suporte → `ensureFont` → picker (via dep) → worker com watchdog de 15s, janela de 3 bitmaps em voo, `pump()` — fallback main-thread só quando `setupFailed`. Mensagens de erro e textos de fase idênticos aos atuais.
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: generator orchestration with injectable deps`.

### Task 12: `src/components/ConfigPanel.tsx` + `useTimerConfig`

**Files:**
- Create: `src/components/ConfigPanel.tsx`, `src/components/ConfigPanel.test.tsx`, `src/hooks/useTimerConfig.ts`, `src/hooks/useTimerConfig.test.ts`

**Interfaces:**
- Consumes: Tasks 3,4,6,8
- Produces: `useTimerConfig(): { config: TimerConfig; set(patch: Partial<TimerConfig>): void; validation: ValidationResult }`; `ConfigPanel({ config, set, validation, onGenerate, onCancel, generating, estimate })`

- [x] **Step 1: Escrever os testes que falham**:

```ts
it('keeps edits in one config object', () => {
  const { result } = renderHook(() => useTimerConfig())
  act(() => result.current.set({ fps: 30 }))
  expect(result.current.config.fps).toBe(30)
  expect(result.current.config.format).toBe('mmm')
})

it('validates as you type', () => {
  const { result } = renderHook(() => useTimerConfig())
  act(() => result.current.set({ finalTimeMs: NaN }))
  expect(result.current.validation.ok).toBe(false)
})
```

```tsx
it('shows the live format example beside the format select', () => {
  const { getByText } = render(<ConfigPanel config={{...DEFAULT_CONFIG, finalTimeMs: 60_000}} set={() => {}} validation={{ok:true,fields:{},summary:''}} generating={false} />)
  expect(getByText('Looks like this on the timer: 1:00.000')).toBeTruthy()
})

it('hides the stream toggle when the File System Access API is missing', () => {
  /* window.showSaveFilePicker removido → queryByLabelText('Stream to disk') é null */
})

it('shows the field error copy from validation', () => {
  const validation = { ok: false, fields: { finalTime: 'Use minutes, seconds, milliseconds — e.g. 01:00.000.' }, summary: 'Final time must be valid (MM:SS.mmm) and greater than 0' }
  const { getByText } = render(<ConfigPanel ... validation={validation} />)
  expect(getByText('Use minutes, seconds, milliseconds — e.g. 01:00.000.')).toBeTruthy()
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — painel controlado com os componentes `src/ui/`; mesma ordem de campos de hoje (Timing → Output → Typografia em `<details>` = `md-*`? usar `<details>` estilizado, fiel ao atual); hints e erros com os textos atuais; estimativa com warning; toggle de stream some sem `showSaveFilePicker`; botão Generate some do fluxo (Task 13).
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: config panel with live validation and estimate`.

### Task 13: `src/hooks/useGenerateFlow.ts` + `src/App.tsx` — fluxo de geração e shell

**Files:**
- Create: `src/hooks/useGenerateFlow.ts`, `src/hooks/useGenerateFlow.test.ts`, `src/App.tsx`, `src/App.test.tsx`
- Modify: `src/main.tsx` (render `<App />`)

**Interfaces:**
- Consumes: Tasks 8,11,12
- Produces: `derivePhase(percent: number, detail?: { timeMs: number }, config?: TimerConfig): string` (puro — os textos `Drawing frames… N%`, `Encoding video…`, `Loading video engine…` de hoje); `useGenerateFlow({ config, deps }): { state: 'idle'|'running'|'done'|'error'; percent: number; phase: string; finish?: { time: string; detail: string }; error?: string; start(): void; cancel(): void; retry(): void }`

- [x] **Step 1: Escrever os testes que falham**:

```ts
describe('derivePhase', () => {
  it('names the exact frame and timer value mid-render', () => {
    expect(derivePhase(42, { timeMs: 25_200 }, { ...DEFAULT_CONFIG, format: 'mmm' }))
      .toBe('Drawing 0:25.200 — 42%')
  })
  it('falls back to plain percent without detail', () => {
    expect(derivePhase(42)).toBe('Drawing frames… 42%')
  })
  it('switches to encoding past 90', () => {
    expect(derivePhase(95)).toBe('Encoding video…')
  })
})

describe('useGenerateFlow', () => {
  it('keeps config on an unsupported-browser failure and offers retry', async () => {
    /* deps.checkSupport → ok:false; start() → state 'error', error contém 'WebCodecs H.264 encoding is required', config intacto */
  })
  it('finishes with the split time in the finish card', async () => {
    /* deps de sucesso → state 'done', finish.time === '1:00.000', detail contém 'speedrun-timer.mp4' e '1920×1080' */
  })
  it('cancel returns to idle silently', async () => { /* deps que cancelam no 3º frame → state 'idle', error undefined */ })
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — hook com o orquestrador injetado; `derivePhase` puro com os textos atuais; cartão de "Time!" no fim (label `Time!`, tempo final no mono, detalhe do arquivo); erro mantém config + botão `Try again`; cancel volta ao idle silenciosamente.
- [x] **Step 4: Implementar `App.tsx`** — topo (marca `Ztime`, tag `Speedrun Timer Generator`, promessa "Frame-accurate MP4 timers, rendered entirely in your browser. Nothing is uploaded."), grid app (ConfigPanel + Monitor), rodapé ("Ztime — free and open source." + link do GitHub + "No uploads, no accounts, no tracking."), bloco `<noscript>` com o texto atual. Conectar `useGenerateFlow`.
- [x] **Step 5: Rodar** → PASS.
- [x] **Step 6: Verificação no browser** — `npm run dev`: gerar um vídeo de 3s @30fps no Chrome (download funciona, cartão "Time!" aparece), cancelar no meio, config preservada; `showSaveFilePicker` presente no Chrome.
- [x] **Step 7: Commit** — `feat: generate flow and app shell`.

### Task 14: Streaming para disco — `src/lib/save-target.ts`

**Files:**
- Create: `src/lib/save-target.ts`, `src/lib/save-target.test.ts`
- Modify: `src/lib/generator.ts` (usar `resolveSaveHandle`)

**Interfaces:**
- Consumes: Task 11
- Produces: `resolveSaveHandle(config, picker: () => Promise<SaveHandleLike|null>): Promise<{ handle: SaveHandleLike | null; cancelled?: boolean }>`; `supportsFilePicker(): boolean`

- [x] **Step 1: Escrever os testes que falham**:

```ts
it('returns null when streaming is off — never opens the picker', async () => {
  const picker = vi.fn()
  expect((await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: false }, picker)).handle).toBeNull()
  expect(picker).not.toHaveBeenCalled()
})

it('treats AbortError as a quiet cancel', async () => {
  const err = Object.assign(new Error('abort'), { name: 'AbortError' })
  const r = await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: true }, () => Promise.reject(err))
  expect(r.cancelled).toBe(true)
})

it('falls back to memory when the picker fails for any other reason', async () => {
  const r = await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: true }, () => Promise.reject(new Error('denied')))
  expect(r).toEqual({ handle: null })
})
```

- [x] **Step 2: Rodar** → FAIL.
- [x] **Step 3: Implementar** — extrair `_pickSaveHandle` de `js/generator.js`; `supportsFilePicker()` = `typeof window.showSaveFilePicker === 'function'`.
- [x] **Step 4: Rodar** → PASS.
- [x] **Step 5: Commit** — `feat: save-target resolution with picker fallbacks`.

### Task 15: Higiene do repo, deploy e README

**Files:**
- Delete: `js/`, `css/style.css`, `server.mjs` (Vite dev substitui), `index.html` antigo (já substituído na Task 1)
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md`, `.gitignore`

**Interfaces:**
- Consumes: tudo
- Produces: workflow de Pages; README com comandos novos

- [x] **Step 1: Deletar** o código antigo após a UI nova substituir tudo (`git rm -r js css server.mjs`).
- [x] **Step 2: Workflow** `.github/workflows/deploy.yml` — em push na `master` (branch atual do repo): checkout, setup-node (LTS), `npm ci`, `npm run build`, `actions/deploy-pages` com `dist/`. Validar com parse YAML local. **Passo manual do mantenedor:** Settings → Pages → Source = *GitHub Actions* (hoje o repo serve a raiz do branch; sem essa troca o site público quebra ou fica obsoleto).
- [x] **Step 3: README** — reescrever: badge/licença preservadas, Quick Start (`npm ci && npm run dev`), comandos, estrutura de pastas nova, "How It Works" (motor intacto + worker Vite), Browser Support, Privacy, Contributing ("no runtime CDN, deps vendadas ou bundled"). Screenshots continuam em `public/screenshots` — atualizar depois (Step 5 da Task 16).
- [x] **Step 4: Rodar** — `npm test`, `npm run build`.
- [x] **Step 5: Commit** — `chore: drop legacy static app, add Pages deploy, rewrite README`.

### Task 16: Verificação final e evidência

**Files:**
- Modify: `public/screenshots/desktop.png`, `public/screenshots/mobile.png`

**Interfaces:**
- Consumes: tudo

- [x] **Step 1: Build de produção** — `npm run build` sem erros/warnings de tipo (`npm run build` inclui `tsc -b`).
- [x] **Step 2: Paridade de saída** — gerar 5s @30fps 1920×1080 (preto/JetBrains/`M:SS.mmm`) com o app novo e comparar com `docs/superpowers/fixtures/reference-5s-30fps-1080p.mp4`: mesma **duração, contagem de frames, fps de trilha e codec**. Bytes idênticos **não** é critério (H.264 de hardware não é determinístico).
- [x] **Step 3: Rotas de falha no browser** — Chromium sem WebCodecs (flag/desabilitar): falha ao gerar, config preservada, retry funciona. API de arquivo ausente: toggle escondido. Chrome: stream-to-disk grava no arquivo escolhido. **Risco residual aceito (documentado, não testado aqui):** Edge e Safari 16.4+ compartilham o caminho WebCodecs mas não podem ser verificados nesta máquina.
- [x] **Step 4: Zero rede após o load** — aba de Network do browser: nenhuma request após o carregamento (fontes/mediabunny bundled).
- [x] **Step 5: Screenshots novos** — desktop + mobile para o README.
- [x] **Step 6: Commit** — `docs: new screenshots`.

---

## Self-review (executado ao escrever)

1. **Cobertura da spec:** scaffold (Task 1) · timer (2) · config+fontes (3) · frame-plan+estimate warnings (4) · tokens M3 cobalto completos + teste de completude (5) · camada MW com receitas de cola testadas (6) · painter+ensureFont (7) · monitor (8) · sessão de encode+muxer (9) · worker adapter (10) · orquestrador com cancel/fallback/unsupported (11) · painel (12) · fluxo+shell+copys (13) · streaming (14) · higiene+deploy+README (15) · verificação+paridade (16). Todos os goals/non-goals/anti-goals endereçados.
2. **Granularidade:** cada passo é uma ação com resultado verificável (teste falha → implementa → passa → commita).
3. **Consistência de tipos:** `TimerConfig`, `TimerFormat`, `Painter`, `GeneratorDeps`, `SaveHandleLike` definidos uma vez e reaproveitados; `derivePhase(percent, detail?, config?)` tem a mesma assinatura em 11 e 13.
4. **Review Focus:** (1) Task 4 cobre grade e metadado de fps; (2) Task 11+13 cobrem cancel nos dois caminhos; (3) Task 13 cobre navegador sem WebCodecs; (4) Task 7 cobre fonte não carregada; (5) Task 12+14 cobrem File System Access.
5. **Proporção:** testes e assinaturas dominam; corpos de algoritmo só onde a assinatura não determina (nenhum corpo escrito — o motor já existe e é traduzido).

## Execution notes (2026-11-30)

- Implemented on branch `rebuild/react-m3` (worktree `.worktrees/ztime-react`); 16 tasks committed task-by-task.
- Task 1's reference fixture was captured retrospectively from the legacy app at commit `b4cb8f9` (before the rebuild) and stored as `docs/superpowers/fixtures/reference-5s-30fps-1080p.mp4` (gitignored); its metadata and the Task 16 parity verdict live in the tracked sibling JSON.
- Task 16 network check: **zero external requests** after load. Two same-origin bundled assets (JetBrains Mono woff2 and the encode-worker chunk) are fetched on demand; there is no runtime CDN.
- Edge and Safari 16.4+ share the WebCodecs path but could not be exercised on this Android/proot machine — accepted residual risk, as stated in the plan.
