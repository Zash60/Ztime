// The vendored timer font catalog — same 27 entries, same order as
// js/config.js's getFontFamilies(). Single source of truth for the font
// select. Every entry is monospaced or carries tabular figures, so exported
// digits do not shift horizontally between frames; a proportional face does
// not belong on this list.
export interface FontFamilyEntry {
  value: string
  label: string
  cssFamily: string // quoted for direct use in a CSS font-family
}

export const FONT_FAMILIES: readonly FontFamilyEntry[] = [
  { value: 'JetBrains Mono', label: 'JetBrains Mono', cssFamily: "'JetBrains Mono', monospace" },
  { value: 'Space Mono', label: 'Space Mono', cssFamily: "'Space Mono', monospace" },
  { value: 'Share Tech Mono', label: 'Share Tech Mono', cssFamily: "'Share Tech Mono', monospace" },
  { value: 'Ubuntu Mono', label: 'Ubuntu Mono', cssFamily: "'Ubuntu Mono', monospace" },
  { value: 'Cascadia Code', label: 'Cascadia Code', cssFamily: "'Cascadia Code', monospace" },
  { value: 'VT323', label: 'VT323', cssFamily: "'VT323', monospace" },
  { value: 'Roboto Mono', label: 'Roboto Mono', cssFamily: "'Roboto Mono', monospace" },
  { value: 'IBM Plex Mono', label: 'IBM Plex Mono', cssFamily: "'IBM Plex Mono', monospace" },
  { value: 'Source Code Pro', label: 'Source Code Pro', cssFamily: "'Source Code Pro', monospace" },
  { value: 'Fira Code', label: 'Fira Code', cssFamily: "'Fira Code', monospace" },
  { value: 'Inconsolata', label: 'Inconsolata', cssFamily: "'Inconsolata', monospace" },
  { value: 'PT Mono', label: 'PT Mono', cssFamily: "'PT Mono', monospace" },
  { value: 'Noto Sans Mono', label: 'Noto Sans Mono', cssFamily: "'Noto Sans Mono', monospace" },
  { value: 'DM Mono', label: 'DM Mono', cssFamily: "'DM Mono', monospace" },
  { value: 'Anonymous Pro', label: 'Anonymous Pro', cssFamily: "'Anonymous Pro', monospace" },
  { value: 'Cutive Mono', label: 'Cutive Mono', cssFamily: "'Cutive Mono', monospace" },
  { value: 'Cousine', label: 'Cousine', cssFamily: "'Cousine', monospace" },
  { value: 'Overpass Mono', label: 'Overpass Mono', cssFamily: "'Overpass Mono', monospace" },
  { value: 'Red Hat Mono', label: 'Red Hat Mono', cssFamily: "'Red Hat Mono', monospace" },
  { value: 'Azeret Mono', label: 'Azeret Mono', cssFamily: "'Azeret Mono', monospace" },
  { value: 'Martian Mono', label: 'Martian Mono', cssFamily: "'Martian Mono', monospace" },
  { value: 'Sometype Mono', label: 'Sometype Mono', cssFamily: "'Sometype Mono', monospace" },
  { value: 'Spline Sans Mono', label: 'Spline Sans Mono', cssFamily: "'Spline Sans Mono', monospace" },
  { value: 'B612 Mono', label: 'B612 Mono', cssFamily: "'B612 Mono', monospace" },
  { value: 'Kode Mono', label: 'Kode Mono', cssFamily: "'Kode Mono', monospace" },
  { value: 'Fragment Mono', label: 'Fragment Mono', cssFamily: "'Fragment Mono', monospace" },
  { value: 'monospace', label: 'System monospace', cssFamily: 'monospace' },
]