/**
 * Installing the app to the home screen.
 *
 * Chromium browsers fire `beforeinstallprompt`, whose `prompt()` opens the
 * native install dialog. It can fire before React mounts, so we listen from
 * module load (imported first in main.tsx). iOS has no such event: there the
 * install sheet shows the Share → « Sur l'écran d'accueil » steps instead.
 */

/** Meta key: the install sheet has popped up once already. */
export const INSTALL_PROMPT_SHOWN = 'installPromptShown'

/** Not in the TS DOM lib. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** `available`: we hold a native prompt. `installed`: installed during this visit. */
export type InstallState = 'none' | 'available' | 'installed'

let deferred: BeforeInstallPromptEvent | null = null
let state: InstallState = 'none'
const listeners = new Set<() => void>()

function setState(next: InstallState) {
  state = next
  listeners.forEach((l) => l())
}

window.addEventListener('beforeinstallprompt', (e) => {
  // Hides Chrome's own mini-infobar: we choose when to offer installing.
  e.preventDefault()
  deferred = e as BeforeInstallPromptEvent
  setState('available')
})

window.addEventListener('appinstalled', () => {
  deferred = null
  setState('installed')
})

export function subscribeInstall(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function getInstallState(): InstallState {
  return state
}

const STANDALONE_QUERY = '(display-mode: standalone)'

/** True when running as the installed app rather than in a browser tab. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.(STANDALONE_QUERY).matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function subscribeStandalone(onChange: () => void) {
  const mql = window.matchMedia?.(STANDALONE_QUERY)
  mql?.addEventListener?.('change', onChange)
  return () => mql?.removeEventListener?.('change', onChange)
}

/** iPhone, iPod, and iPads (which report themselves as a touch Mac). */
export function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

/** Opens the native install dialog. The event can only be used once. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred
  if (!event) return 'unavailable'
  deferred = null
  setState('none')
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome
}
