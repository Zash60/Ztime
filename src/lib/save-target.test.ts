import { describe, it, expect, vi, afterEach } from 'vitest'
import { resolveSaveHandle, supportsFilePicker } from './save-target'
import { DEFAULT_CONFIG } from './config'
import type { SaveHandleLike } from '../workers/encode-session'

afterEach(() => {
  Reflect.deleteProperty(window, 'showSaveFilePicker')
})

describe('resolveSaveHandle', () => {
  it('returns null when streaming is off — never opens the picker', async () => {
    const picker = vi.fn()
    const r = await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: false }, picker)
    expect(r.handle).toBeNull()
    expect(r.cancelled).toBeUndefined()
    expect(picker).not.toHaveBeenCalled()
  })

  it('returns the handle from the picker when streaming is enabled', async () => {
    const handle = { createWritable: vi.fn() } as unknown as SaveHandleLike
    const picker = vi.fn(async () => handle)
    expect((await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: true }, picker)).handle).toBe(handle)
  })

  it('treats AbortError as a quiet cancel', async () => {
    const err = Object.assign(new Error('abort'), { name: 'AbortError' })
    const r = await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: true }, () => Promise.reject(err))
    expect(r).toEqual({ handle: null, cancelled: true })
  })

  it('falls back to memory when the picker fails for any other reason', async () => {
    const r = await resolveSaveHandle({ ...DEFAULT_CONFIG, saveToDisk: true }, () => Promise.reject(new Error('denied')))
    expect(r).toEqual({ handle: null })
  })
})

describe('supportsFilePicker', () => {
  it('is false without showSaveFilePicker', () => {
    Reflect.deleteProperty(window, 'showSaveFilePicker')
    expect(supportsFilePicker()).toBe(false)
  })

  it('is true when the API exists', () => {
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: vi.fn() })
    expect(supportsFilePicker()).toBe(true)
  })
})
