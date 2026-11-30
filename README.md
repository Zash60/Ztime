# Ztime — Speedrun Timer Generator

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![100% client-side](https://img.shields.io/badge/100%25-client--side-brightgreen)](#browser-support)

Generate pixel-accurate MP4 videos of a speedrun timer counting from 0 to your final split — frame-perfect, fully client-side, no upload.

**[Live demo →](https://zash60.github.io/Ztime/)**

## Screenshots

| Desktop | Mobile |
|---|---|
| ![Desktop](public/screenshots/desktop.png) | ![Mobile](public/screenshots/mobile.png) |

## Features

- **Frame-accurate timing** — every frame lands on the exact millisecond grid for your FPS
- **Configurable FPS** — 1–240, including fractional rates (23.976, 29.97, 59.94)
- **Multiple resolutions** — HD 720p, Full HD 1080p, 4K
- **11 timer formats** — from `M:SS.mmm` to `H:MM:SS` and centisecond/decisecond variants
- **26 vendored monospace fonts** — JetBrains Mono, Space Mono, Share Tech Mono, Ubuntu Mono, Cascadia Code, VT323, Roboto Mono, IBM Plex Mono, Source Code Pro, Fira Code, Inconsolata, PT Mono, Noto Sans Mono, DM Mono, Anonymous Pro, Cutive Mono, Cousine, Overpass Mono, Red Hat Mono, Azeret Mono, Martian Mono, Sometype Mono, Spline Sans Mono, B612 Mono, Kode Mono, Fragment Mono — no CDN, no system-font dependency
- **Hardware-accelerated encoding** — WebCodecs H.264 with realtime latency mode, running in a dedicated Vite-built Web Worker; the UI stays responsive and muxing never blocks the main thread
- **Optional disk streaming** — with the File System Access API (Chrome/Edge) the MP4 is written straight to the file you pick as it encodes instead of being buffered in memory — a big win on long or 4K exports
- **Per-export timing breakdown** — paint / encode / finalize timings are logged to the console on every export
- **100% offline** — no server, no CDN, no upload; everything runs in your browser
- **Live preview** — see the timer before you generate
- **Cancel anytime** — stop generation mid-encode without losing your config

## Quick Start

Requires Node 20+ (Node 24 recommended).

```bash
git clone https://github.com/Zash60/Ztime.git
cd Ztime
npm ci
npm run dev
```

Open the local URL printed by Vite (the app is served under `/Ztime/`).

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm test` | Vitest unit / component suite |
| `npm run build` | Type-check (`tsc -b`) and production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Oxlint static checks |

Deployment is automated by `.github/workflows/deploy.yml` on pushes to `master`. **Maintainer setup once:** Settings → Pages → Source = *GitHub Actions*.

## Configuration

| Option | Range | Default |
|---|---|---|
| Final time | `MM:SS.mmm` or `HH:MM:SS.mmm` | `01:00.000` |
| FPS | 1–240 | 60 |
| Resolution | 1280×720, 1920×1080, 3840×2160 | 1920×1080 |
| Background | Black, White, Red, Green, Blue | Black |
| Stream to disk | Off/on — pick a file, MP4 is streamed to it as it encodes (Chrome/Edge) | Off |
| Font family | 26 vendored monospace faces + system fallback | JetBrains Mono |
| Font size | 8–200 px | 180 |
| Font color | Any hex color | `#ffffff` |
| Time format | 11 formats (mmm, cc, d, s, hmmm, hcc, hd, hs, ssmmm, sscc, ssd) | `M:SS.mmm` |

## How It Works

1. **Frame plan** — pure logic in `src/lib/frame-plan.ts` computes exact timestamps, starting at `00:00.000` and ending precisely on your final split.
2. **Canvas rendering** — `src/lib/frame-painter.ts` paints each frame on a `<canvas>` with the selected font (loaded first), color and format.
3. **Hardware encode** — frames are painted on the main thread (it owns the document Font Loading API) as transferable `ImageBitmap`s and encoded in the Vite-built worker (`src/workers/encode.worker.ts`) via WebCodecs H.264 in realtime mode. The worker owns the encoder, the MP4 muxer and the optional disk stream.
4. **MP4 muxing** — [Mediabunny](https://github.com/Vanilagy/mediabunny) (vendored, MPL-2.0, see `src/vendor/mediabunny.LICENSE`) packages the encoded stream into a standards-compliant MP4.
5. **Download** — the finished file saves directly to your device, or streams into the file you picked.

The encode session (`src/workers/encode-session.ts`) and orchestrator (`src/lib/generator.ts`) take their platform touchpoints by injection, so frame plans, cancellation, fallback paths and picker failures are covered by unit tests rather than guessed.

## Project Structure

```
src/
  components/   ConfigPanel, Monitor
  hooks/        useTimerConfig, useGenerateFlow
  lib/          timer, config, fonts, frame-plan, frame-painter,
                muxer, generator, save-target (pure/testable logic)
  styles/       Material 3 tokens, Rig styles, vendored fonts
  ui/           thin React wrappers over @material/web
  workers/      encode session + Vite worker adapter
  vendor/       vendored mediabunny (MPL-2.0)
fonts/          font licenses and attribution
docs/           design spec and implementation plan
public/screenshots/  README assets
```

React 19 + TypeScript strict + Material Web 2.5, built with Vite. Every font and the muxer are bundled or vendored — there is no runtime CDN.

## Browser Support

| Browser | Minimum version | Notes |
|---|---|---|
| Chrome | 94+ | Full hardware encode |
| Edge | 94+ | Full hardware encode |
| Safari | 16.4+ | Full hardware encode |
| Firefox | — | Not supported (no WebCodecs H.264 encoder) |

Unsupported browsers fail at generation time with an explanatory message and a retry, keeping your settings — the encode is only attempted once you press Generate.

Disk streaming additionally requires the File System Access API (Chrome/Edge only); the toggle is hidden where the API is unavailable.

## Privacy

Everything runs locally: no uploads, no accounts, no analytics, no network calls after the page and its bundled assets load.

## Contributing

Issues and pull requests are welcome at [github.com/Zash60/Ztime](https://github.com/Zash60/Ztime). Keep the offline promise: no runtime CDN — dependencies are vendored or bundled into the build. Run `npm test` and `npm run build` before opening a PR.

## License

Code: MIT (see [`LICENSE`](LICENSE)). Fonts: SIL Open Font License 1.1 / Ubuntu Font License 1.0 (see [`fonts/ATTRIBUTION.md`](fonts/ATTRIBUTION.md)). Mediabunny: MPL-2.0 (see [`src/vendor/mediabunny.LICENSE`](src/vendor/mediabunny.LICENSE)).
