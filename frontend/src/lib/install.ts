export const INSTALL_PROMPT_SHOWN = 'installPromptShown'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState = 'none' | 'nativePromptHeld' | 'installedThisVisit'

let heldNativePrompt: BeforeInstallPromptEvent | null = null
let state: InstallState = 'none'
const listeners = new Set<() => void>()

function setState(next: InstallState) {
  state = next
  listeners.forEach((l) => l())
}

function holdNativePrompt(e: Event) {
  e.preventDefault()
  heldNativePrompt = e as BeforeInstallPromptEvent
  setState('nativePromptHeld')
}

function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', holdNativePrompt)
  window.addEventListener('appinstalled', () => {
    heldNativePrompt = null
    setState('installedThisVisit')
  })
}

listenForInstallPrompt()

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

function isIpadReportingItselfAsTouchMac(): boolean {
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

export function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || isIpadReportingItselfAsTouchMac()
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const singleUsePrompt = heldNativePrompt
  if (!singleUsePrompt) return 'unavailable'
  heldNativePrompt = null
  setState('none')
  await singleUsePrompt.prompt()
  const { outcome } = await singleUsePrompt.userChoice
  return outcome
}
