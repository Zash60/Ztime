# Font Catalog Trim — Design

Date: 2026-11-30

## Intent

The vendored font picker has 26 monospaced faces. Several are nearly indistinguishable at timer size (`0:00.000`), so the choice feels noisier than it is useful. Reduce the catalog to 20 faces by removing the redundant ones, without adding replacements or changing how timer rendering works.

## Goals

- Keep one clear representative per visual family/cluster: clean sans, humanist, typewriter, squared, technical/quirky.
- Keep the default (`JetBrains Mono`) and all tabular-digit guarantees.
- Keep the app fully offline: no new downloads at runtime, no CDN.

## Non-goals

- Adding new font families (the user chose trimming only).
- Changing the timer painter, formats, export parity, or UI beyond the font dropdown/list.
- Reordering the remaining fonts; keep their current relative order.

## Anti-goals

- A proportional or non-tabular face entering the catalog.
- Leaving dead `@font-face` rules, woff2 files, licenses, or README claims for removed families.
- Breaking the "27 entries (26 vendored + system fallback)" test without deliberately updating it to the new count.

## Constraints

- `FONT_FAMILIES[0]` must remain `JetBrains Mono` (default config).
- `FONT_FAMILIES` ends with `monospace` / `System monospace`.
- Fontsource 5.3.0 latin 400 woff2 files, OFL/UFL licenses preserved in `fonts/`.
- Vite fingerprints the remaining woff2 assets under `/Ztime/`.

## Approaches considered

1. **Swap six near-duplicates one-for-one** — keeps 26 choices; rejected by the user.
2. **Cut six and ship 20** — chosen: less redundancy, smaller bundle, no new licensing work.
3. **Keep all 26 and only reorder** — rejected: does not reduce the look-alike problem.

## Design

Remove these six families (and only these):

- `Roboto Mono` — redundant with `JetBrains Mono` / `Source Code Pro`.
- `Noto Sans Mono` — same clean grotesque cluster.
- `Overpass Mono` — same clean grotesque cluster.
- `Cousine` — redundant with `Ubuntu Mono` / `Fragment Mono`.
- `Kode Mono` — redundant with `Spline Sans Mono` / `B612 Mono`.
- `Sometype Mono` — redundant with `IBM Plex Mono` / `Red Hat Mono`.

Remaining 20, in current relative order:
`JetBrains Mono`, `Space Mono`, `Share Tech Mono`, `Ubuntu Mono`, `Cascadia Code`, `VT323`, `IBM Plex Mono`, `Source Code Pro`, `Fira Code`, `Inconsolata`, `PT Mono`, `DM Mono`, `Anonymous Pro`, `Cutive Mono`, `Red Hat Mono`, `Azeret Mono`, `Martian Mono`, `Spline Sans Mono`, `B612 Mono`, `Fragment Mono`.

Touches:

- `src/lib/fonts.ts` — remove six entries.
- `src/lib/config.test.ts` — update the count expectation from 27 to 21 (20 + system fallback) and keep the first/last assertions.
- `src/styles/fonts/fonts.css` — remove the six `@font-face` blocks.
- `src/styles/fonts/*.woff2` — delete the six matching files.
- `fonts/ATTRIBUTION.md` — remove the six table rows; update the batch-2 count from twenty to fourteen.
- `fonts/<family>-LICENSE` — delete licenses for the six removed batch-2 families.
- `README.md` — change "26 vendored monospace fonts" to "20" and drop the six names.

## Left to the builder

Execute the exact removal list, then run `npm test`, `npm run build`, and a browser check that the dropdown has 21 options and the preview still paints tabular digits with the default font. No new fonts are downloaded or added.
