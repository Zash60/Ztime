// Ztime shell: masthead, config panel, live monitor and footer.
// Production-only platform wiring lives here; the hooks and lib modules
// stay injectable and DOM-free.
import { useMemo } from 'react'
import { ConfigPanel } from './components/ConfigPanel'
import { Monitor } from './components/Monitor'
import { useGenerateFlow } from './hooks/useGenerateFlow'
import { useTimerConfig } from './hooks/useTimerConfig'
import { estimate } from './lib/frame-plan'
import { ensureFont, createFramePainter } from './lib/frame-painter'
import { cancelledError, type GeneratorDeps, type SupportResult, type WorkerLike } from './lib/generator'
import type { MuxerModule } from './lib/muxer'
import type { SaveHandleLike } from './workers/encode-session'

// Runtime capability gate. Never throws: returns ok:false with the current
// human-readable reason when WebCodecs H.264 encoding is unavailable.
async function checkSupport(width: number, height: number): Promise<SupportResult> {
  const webrtc = globalThis as typeof globalThis & {
    VideoEncoder?: {
      isConfigSupported(config: { codec: string; width: number; height: number }): Promise<{ supported?: boolean }>
    }
  }
  if (typeof webrtc.VideoEncoder === 'undefined') {
    return { ok: false, reason: 'this browser has no WebCodecs VideoEncoder' }
  }
  try {
    const result = await webrtc.VideoEncoder.isConfigSupported({
      codec: 'avc1.420034', width, height,
    })
    if (!result || result.supported === false) {
      return { ok: false, reason: 'this browser cannot encode H.264 at this resolution' }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: 'H.264 support check failed: ' + (err instanceof Error ? err.message : String(err)) }
  }
}

// File System Access picker: AbortError is a quiet cancel; any other
// failure falls back to memory so generation is never blocked. (Task 14
// extracts this into src/lib/save-target.ts.)
async function pickSaveHandle(config: { saveToDisk: boolean }): Promise<SaveHandleLike | null> {
  if (!config.saveToDisk) return null
  const win = window as Window & {
    showSaveFilePicker?: (opts: unknown) => Promise<SaveHandleLike>
  }
  if (typeof win.showSaveFilePicker !== 'function') return null
  try {
    return await win.showSaveFilePicker({
      suggestedName: 'speedrun-timer.mp4',
      types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }],
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      const cancelled = cancelledError()
      cancelled.message = 'Save cancelled.'
      throw cancelled
    }
    return null
  }
}

const PRODUCTION_DEPS: GeneratorDeps = {
  checkSupport,
  ensureFont,
  createCanvas: (width, height) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  },
  createFramePainter,
  createImageBitmap: (canvas) => createImageBitmap(canvas),
  // Vite emits the worker as its own chunk; the DOM Worker type is wider
  // than the narrow WorkerLike the orchestrator consumes.
  createWorker: () => new Worker(new URL('./workers/encode.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike,
  importMuxer: async () => import('./vendor/mediabunny.min.mjs').then((m) => m as unknown as MuxerModule),
  pickSaveHandle,
  now: () => performance.now(),
}

export default function App() {
  const { config, set, setFont, validation } = useTimerConfig()
  const deps = useMemo(() => PRODUCTION_DEPS, [])
  const flow = useGenerateFlow({ config, deps })
  const est = useMemo(() => estimate(config), [config])

  return (
    <div className="rig-shell">
      <header className="rig-masthead">
        <div className="rig-masthead-inner">
          <div>
            <div className="rig-brand">Ztime</div>
            <div className="rig-tag">Speedrun Timer Generator</div>
          </div>
          <p className="rig-promise">
            Frame-accurate MP4 timers, rendered entirely in your browser. Nothing is uploaded.
          </p>
        </div>
      </header>

      <main className="rig-main">
        <div className="rig-app">
          <ConfigPanel
            config={config}
            set={set}
            setFont={setFont}
            validation={validation}
            estimate={est}
            generating={flow.state === 'running'}
            phase={flow.phase}
            percent={flow.percent}
            finish={flow.finish}
            error={flow.error}
            onGenerate={() => { void flow.start() }}
            onCancel={flow.cancel}
            onRetry={flow.retry}
          />
          <Monitor config={config} timeMs={flow.state === 'done' ? config.finalTimeMs : 0} />
        </div>
      </main>

      <footer className="rig-footer">
        <div className="rig-footer-inner">
          <p>
            Ztime — free and open source.{' '}
            <a href="https://github.com/Zash60/Ztime" rel="noopener noreferrer">Source on GitHub</a>.
          </p>
          <p>No uploads, no accounts, no tracking.</p>
        </div>
      </footer>
    </div>
  )
}
