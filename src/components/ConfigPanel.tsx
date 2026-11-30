// Controlled config panel: fields mirror the current app's order and copy —
// Timing → Output → Typography in a disclosure — with validation, the live
// format example and the frame estimate derived from props.
import { BACKGROUNDS, FORMAT_LABELS, FORMATS, RESOLUTIONS, parseTime, type TimerConfig, type ValidationResult } from '../lib/config'
import { FONT_FAMILIES } from '../lib/fonts'
import { formatTime } from '../lib/timer'
import { Button } from '../ui/Button'
import { ProgressBar } from '../ui/ProgressBar'
import { Select } from '../ui/Select'
import { Switch } from '../ui/Switch'
import { TextField } from '../ui/TextField'
import type { Estimate } from '../lib/frame-plan'

export interface ConfigPanelProps {
  config: TimerConfig
  set(patch: Partial<TimerConfig>): void
  setFont?(patch: Partial<TimerConfig['font']>): void
  validation: ValidationResult
  onGenerate(): void
  onCancel(): void
  generating: boolean
  estimate: Estimate
  // Flow state from useGenerateFlow (Task 13); optional while the panel is
  // used standalone in tests.
  phase?: string
  percent?: number
  finish?: { time: string; detail: string }
  error?: string
  onRetry?(): void
}

// File System Access exists in Chrome/Edge only. Replaced by the shared
// save-target helper in Task 14.
function hasFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as Window & {
    showSaveFilePicker?: unknown
  }).showSaveFilePicker === 'function'
}

export function ConfigPanel({
  config, set, setFont, validation, onGenerate, onCancel, generating, estimate,
  phase, percent = 0, finish, error, onRetry,
}: ConfigPanelProps) {
  const { fps, finalTime, finalTimeMs, format, width, height, background, saveToDisk, font } = config
  const formatExample = Number.isFinite(finalTimeMs) && finalTimeMs > 0
    ? `Looks like this on the timer: ${formatTime(finalTimeMs, fps, format)}`
    : 'Type a valid final time to preview the format.'
  const resolutionValue = `${width}x${height}`
  const patchFont = (patch: Partial<TimerConfig['font']>) => {
    if (setFont) setFont(patch)
    else set({ font: { ...font, ...patch } })
  }

  return (
    <section className="rig-panel" aria-label="Timer configuration">
      <h2 className="rig-panel-title">Timer Configuration</h2>

      <fieldset className="rig-fieldset">
        <legend>Timing</legend>
        <TextField
          id="finalTime"
          label="Final time"
          value={finalTime}
          onValue={(v) => set({ finalTime: v, finalTimeMs: parseTime(v) })}
          supportingText="Your run's final split — minutes, seconds, milliseconds. Try 01:00.000 or 1:02:03.456 for runs over an hour."
        />
        <p className="rig-field-error" aria-live="polite">{validation.fields.finalTime}</p>

        <TextField
          id="fps"
          label="Frames per second"
          type="number"
          value={String(fps)}
          onValue={(v) => set({ fps: Number(v) })}
          supportingText="Match your recording: 30 for most captures, 60 for smooth splits."
        />
        <p className="rig-field-error" aria-live="polite">{validation.fields.fps}</p>

        <Select
          id="timeFormat"
          label="Time format"
          value={format}
          onValue={(v) => set({ format: v as TimerConfig['format'] })}
          options={FORMATS.map((f) => ({ value: f, label: FORMAT_LABELS[f] }))}
        />
        <p className="rig-format-example" aria-live="polite">{formatExample}</p>
      </fieldset>

      <fieldset className="rig-fieldset">
        <legend>Output</legend>
        <Select
          id="resolution"
          label="Resolution"
          value={resolutionValue}
          onValue={(v) => {
            const found = RESOLUTIONS.find((r) => r.value === v)
            if (found) set({ width: found.width, height: found.height })
          }}
          options={RESOLUTIONS.map((r) => ({ value: r.value, label: r.label }))}
        />
        <Select
          id="background"
          label="Background"
          value={background}
          onValue={(v) => set({ background: v })}
          options={BACKGROUNDS}
        />
        {hasFilePicker() ? (
          <Switch
            checked={saveToDisk}
            onChange={(checked) => set({ saveToDisk: checked })}
            label="Stream to disk"
            supportingText="Pick a file up front and the MP4 is written straight to it as it encodes. Uses far less memory on long or 4K exports. Chrome and Edge only."
          />
        ) : null}
      </fieldset>

      <details className="rig-disclosure">
        <summary>Typography</summary>
        <div className="rig-disclosure-body">
          <Select
            id="fontFamily"
            label="Font family"
            value={font.family}
            onValue={(v) => patchFont({ family: v })}
            options={FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
          />
          <TextField
            id="fontSize"
            label="Font size (px)"
            type="number"
            value={String(font.size)}
            onValue={(v) => patchFont({ size: Number(v) })}
            supportingText="8–200 px. Big timers stay readable after upload compression."
          />
          <p className="rig-field-error" aria-live="polite">{validation.fields.fontSize}</p>
          <label className="rig-color-row" htmlFor="fontColor">
            <span>Font color</span>
            <input
              id="fontColor"
              className="rig-color-input"
              type="color"
              value={font.color}
              onInput={(e) => patchFont({ color: e.currentTarget.value })}
            />
          </label>
        </div>
      </details>

      <div className="rig-actions">
        <Button onClick={onGenerate} disabled={!validation.ok || generating}>Generate Video</Button>
        <span hidden={!generating}><Button onClick={onCancel}>Cancel</Button></span>
      </div>

      <p className="rig-readout" aria-live="polite">
        {validation.ok
          ? `${estimate.frames} frames · ${estimate.seconds}s video${estimate.warning}`
          : ''}
      </p>
      {!validation.ok && validation.summary ? (
        <p className="rig-error" role="alert">{validation.summary}</p>
      ) : null}

      {generating ? (
        <div className="rig-flow" aria-live="polite">
          <p className="rig-readout">{phase || 'Drawing frames…'}</p>
          <ProgressBar value={percent} />
        </div>
      ) : null}
      {finish ? (
        <div className="rig-finish" role="status">
          <div className="rig-finish-label">Time!</div>
          <div className="rig-finish-time">{finish.time}</div>
          <div className="rig-finish-detail">{finish.detail}</div>
        </div>
      ) : null}
      {error ? (
        <div className="rig-error-banner" role="alert">
          <span>{error}</span>
          {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        </div>
      ) : null}
    </section>
  )
}
