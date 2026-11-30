// File System Access resolution. The picker is injected so the three outcomes
// — handle, quiet user cancel (AbortError), and any other failure — are pure
// and testable. A non-AbortError failure always falls back to an in-memory
// export: generation is never blocked by the save dialog.
import type { SaveHandleLike } from '../workers/encode-session'

export interface SaveTargetResult {
  handle: SaveHandleLike | null
  cancelled?: boolean
}

export type SavePicker = () => Promise<SaveHandleLike | null>

// Exists in Chrome/Edge only; the panel hides the toggle elsewhere.
export function supportsFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as Window & {
    showSaveFilePicker?: unknown
  }).showSaveFilePicker === 'function'
}

export async function resolveSaveHandle(
  config: { saveToDisk: boolean },
  picker: SavePicker,
): Promise<SaveTargetResult> {
  if (!config.saveToDisk) return { handle: null }
  try {
    return { handle: await picker() }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { handle: null, cancelled: true }
    }
    return { handle: null }
  }
}
