import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPublicAppUrl } from './publicAppUrl'

describe('getPublicAppUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses VITE_PUBLIC_APP_URL and strips a trailing slash', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://talmyeda.example/')
    expect(getPublicAppUrl()).toBe('https://talmyeda.example')
  })

  it('falls back to the current origin in a normal browser', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', '')
    expect(getPublicAppUrl()).toBe(window.location.origin)
  })

  it('returns null inside Electron (file://) when nothing is configured', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', '')
    vi.stubGlobal('location', { protocol: 'file:', origin: 'null' })
    expect(getPublicAppUrl()).toBeNull()
  })
})
