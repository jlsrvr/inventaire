import { afterEach, describe, expect, it, vi } from 'vitest'
import { getInstallState, isIos, isStandalone, promptInstall } from './install'

function fakePrompt(outcome: 'accepted' | 'dismissed') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
    userChoice: Promise.resolve({ outcome }),
  })
  window.dispatchEvent(event)
  return event
}

// jsdom doesn't define it, so it can't be spied on.
function setTouchPoints(n: number) {
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => n })
}

afterEach(() => {
  // Back to "no prompt held" between tests (the store is module-level).
  void promptInstall()
  vi.restoreAllMocks()
})

describe('install', () => {
  it('holds the browser prompt instead of letting it show on its own', () => {
    const event = fakePrompt('accepted')
    expect(event.defaultPrevented).toBe(true)
    expect(getInstallState()).toBe('available')
  })

  it('opens the native dialog once and reports the choice', async () => {
    const event = fakePrompt('dismissed')
    expect(await promptInstall()).toBe('dismissed')
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(getInstallState()).toBe('none')
    expect(await promptInstall()).toBe('unavailable')
  })

  it('remembers an install made during this visit', () => {
    fakePrompt('accepted')
    window.dispatchEvent(new Event('appinstalled'))
    expect(getInstallState()).toBe('installed')
  })

  it('detects iPhones and touch iPads', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')
    expect(isIos()).toBe(true)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh)')
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    setTouchPoints(5)
    expect(isIos()).toBe(true)
    setTouchPoints(0)
    expect(isIos()).toBe(false)
  })

  it('is not standalone in a plain browser tab', () => {
    expect(isStandalone()).toBe(false)
  })
})
