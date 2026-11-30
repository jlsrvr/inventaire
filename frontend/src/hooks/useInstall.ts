import { useSyncExternalStore } from 'react'
import {
  getInstallState,
  isIos,
  isStandalone,
  subscribeInstall,
  subscribeStandalone,
} from '../lib/install'

/** How the install sheet can help: native dialog, iOS steps, or generic steps. */
export type InstallMode = 'native' | 'ios' | 'manual'

export function useInstall(): { installed: boolean; mode: InstallMode } {
  const state = useSyncExternalStore(subscribeInstall, getInstallState)
  const standalone = useSyncExternalStore(subscribeStandalone, isStandalone)
  return {
    installed: standalone || state === 'installed',
    mode: state === 'available' ? 'native' : isIos() ? 'ios' : 'manual',
  }
}
