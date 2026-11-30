import { useSyncExternalStore } from 'react'
import {
  getInstallState,
  isIos,
  isStandalone,
  subscribeInstall,
  subscribeStandalone,
} from '../lib/install'

export type InstallMode = 'native' | 'ios' | 'manual'

export function useInstall(): { installed: boolean; mode: InstallMode } {
  const state = useSyncExternalStore(subscribeInstall, getInstallState)
  const standalone = useSyncExternalStore(subscribeStandalone, isStandalone)
  return {
    installed: standalone || state === 'installedThisVisit',
    mode: state === 'nativePromptHeld' ? 'native' : isIos() ? 'ios' : 'manual',
  }
}
