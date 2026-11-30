// Frame plan, encoder sizing and the pre-flight estimate — TypeScript port
// of the pure parts of js/generator.js + the warning rule in js/config.js.
import type { TimerConfig } from './config'

// Frame display times in ms: starts at 0 and always ends exactly at
// finalTimeMs, so the requested final time is visible in the video.
export function frameTimes(finalTimeMs: number, fps: number): number[] {
  const frameDuration = 1000 / fps
  const totalFrames = Math.ceil((finalTimeMs / 1000) * fps)
  const times: number[] = []
  for (let i = 0; i <= totalFrames; i++) {
    times.push(Math.min(i * frameDuration, finalTimeMs))
  }
  return times
}

// Exact per-frame timestamps in seconds plus the constant frame duration.
// Duration is 1/fps for every frame (last included), so the output duration
// equals times.length/fps.
export function framePlan(finalTimeMs: number, fps: number): { times: number[]; duration: number } {
  return {
    times: frameTimes(finalTimeMs, fps).map((ms) => ms / 1000),
    duration: 1 / fps,
  }
}

// fps metadata for the track: only integer fps or exact standard fractional
// rates (23.976/29.97/59.94 as exact x/1001 divisions). Arbitrary fractional
// fps relies on exact per-frame durations instead.
export function trackOptions(fps: number): { frameRate?: number } {
  const standards = [24000 / 1001, 30000 / 1001, 60000 / 1001]
  const known = Number.isInteger(fps) || standards.some((s) => Math.abs(fps - s) < 1e-9)
  return known ? { frameRate: fps } : {}
}

// Target bitrate in bits/sec (~0.25 bits/pixel at 30fps, scaled up with fps
// so per-frame quality holds at high frame rates; never scaled below the
// 30fps baseline).
export function bitrateFor(width: number, height: number, fps: number): number {
  return Math.round(width * height * 0.25 * Math.max(1, fps / 30))
}

// Encoder settings shared by the worker and the main-thread fallback, so
// both paths produce the same file.
export function encoderSettings(config: TimerConfig): { bitrate: number; frameRate: number | null } {
  return {
    bitrate: bitrateFor(config.width, config.height, config.fps),
    frameRate: trackOptions(config.fps).frameRate ?? null,
  }
}

export interface Estimate {
  frames: number
  seconds: number
  warning: string
}

// Frame-count forecast plus the current app's big-render warning:
// >7200 frames anywhere, or >1800 frames at 4K.
export function estimate(config: TimerConfig): Estimate {
  const times = frameTimes(config.finalTimeMs, config.fps)
  const frames = times.length
  const heavy4k = frames > 1800 && config.width === 3840 && config.height === 2160
  const warning = frames > 7200 || heavy4k
    ? ' — big render: keep this tab in front until it finishes.'
    : ''
  return { frames, seconds: config.finalTimeMs / 1000, warning }
}