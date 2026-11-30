// The generate/cancel/retry flow around the orchestrator: owns UI state,
// phase copy and the download, but never mutates the config. A cancelled
// generation returns to idle silently; real failures keep the settings and
// offer Try again.
import { useCallback, useRef, useState } from 'react'
import { generate, type GeneratorDeps, type GenerateResult } from '../lib/generator'
import { formatTime } from '../lib/timer'
import { DEFAULT_CONFIG, type TimerConfig } from '../lib/config'

export type FlowDeps = GeneratorDeps

export type FlowState = 'idle' | 'running' | 'done' | 'error'

export interface FlowDetail {
  frame: number
  total: number
  timeMs: number
}

export interface FlowOptions {
  config: TimerConfig
  deps: FlowDeps
  // Injected for tests/embedding; production uses the real orchestrator.
  generateImpl?: (config: TimerConfig, deps: GeneratorDeps, cb: {
    onProgress?(percent: number, detail: FlowDetail): void
    onPhase?(text: string): void
  }) => Promise<GenerateResult>
  downloadBlob?: (blob: Blob, name: string) => void
}

export interface FlowApi {
  state: FlowState
  percent: number
  phase: string
  finish?: { time: string; detail: string }
  error?: string
  start(): Promise<void>
  cancel(): void
  retry(): void
}

// Truthful waiting: name the exact frame and timer value being drawn, with
// the plain percent fallback and the encoding switch past 90%.
export function derivePhase(percent: number, detail?: Partial<FlowDetail>, config: TimerConfig = DEFAULT_CONFIG): string {
  const rounded = Math.min(100, Math.round(percent))
  if (rounded >= 90) return 'Encoding video…'
  if (detail && Number.isFinite(detail.timeMs)) {
    return `Drawing ${formatTime(detail.timeMs ?? 0, config.fps, config.format)} — ${rounded}%`
  }
  return `Drawing frames… ${rounded}%`
}

function downloadInBrowser(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function useGenerateFlow({ config, deps, generateImpl = generate, downloadBlob = downloadInBrowser }: FlowOptions): FlowApi {
  const [state, setState] = useState<FlowState>('idle')
  const [percent, setPercent] = useState(0)
  const [phase, setPhase] = useState('')
  const [finish, setFinish] = useState<{ time: string; detail: string } | undefined>()
  const [error, setError] = useState<string | undefined>()
  const cancelRequested = useRef(false)

  const start = useCallback(async () => {
    cancelRequested.current = false
    setState('running')
    setPercent(0)
    setPhase('Loading video engine…')
    setFinish(undefined)
    setError(undefined)
    try {
      const result = await generateImpl(config, {
        ...deps,
        // Local cancel flag OR an injected one (tests script mid-encode
        // cancellation through deps.isCancelled).
        isCancelled: () => cancelRequested.current || (deps.isCancelled?.() ?? false),
      }, {
        onProgress: (p, detail) => {
          setPercent(Math.min(100, Math.round(p)))
          setPhase(derivePhase(p, detail, config))
        },
        onPhase: (text) => setPhase(text),
      })

      const fileName = result.suggestedName || 'speedrun-timer.mp4'
      if (!result.streamed && result.blob) downloadBlob(result.blob, fileName)
      const destination = result.streamed ? `${fileName} (streamed to disk)` : fileName
      const time = formatTime(config.finalTimeMs, config.fps, config.format)
      setFinish({
        time,
        detail: `Run video saved — ${destination} (${config.width}×${config.height}, ${config.fps} fps). Generate again to iterate on the split.`,
      })
      setState('done')
    } catch (err) {
      const e = err as Error & { code?: string }
      if (e?.code === 'CANCELLED' || cancelRequested.current) {
        // Cancellation is not a failure: back to idle with no message.
        setState('idle')
        setPhase('')
        setPercent(0)
        return
      }
      const reason = e?.message ? e.message : String(e)
      setError(`Run stopped — ${reason} Your settings are kept, try again when ready.`)
      setState('error')
    }
  }, [config, deps, downloadBlob, generateImpl])

  const cancel = useCallback(() => {
    cancelRequested.current = true
  }, [])

  const retry = useCallback(() => {
    void start()
  }, [start])

  return { state, percent, phase, finish, error, start, cancel, retry }
}
