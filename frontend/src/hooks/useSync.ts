import { useCallback, useEffect, useRef, useState } from 'react'
import { sync, Unauthorized } from '../lib/sync'

export const EDIT_SYNC_DELAY_MS = 1500
export const PERIODIC_SYNC_MS = 60_000

export type SyncError = 'unauthorized' | 'failed' | null

export function useSync(enabled: boolean) {
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<SyncError>(null)
  const mounted = useRef(true)
  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const run = useCallback(async () => {
    if (!enabled || !navigator.onLine) return
    setSyncing(true)
    try {
      await sync()
      if (mounted.current) setError(null)
    } catch (err) {
      if (mounted.current) setError(err instanceof Unauthorized ? 'unauthorized' : 'failed')
    } finally {
      if (mounted.current) setSyncing(false)
    }
  }, [enabled])

  useEffect(() => {
    mounted.current = true
    if (!enabled) return

    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }

    const deferredInitialSync = setTimeout(run, 0)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', onVisible)
    const interval = setInterval(run, PERIODIC_SYNC_MS)
    return () => {
      mounted.current = false
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', onVisible)
      clearTimeout(deferredInitialSync)
      clearInterval(interval)
      clearTimeout(editTimer.current)
    }
  }, [enabled, run])

  const requestSync = useCallback(() => {
    clearTimeout(editTimer.current)
    editTimer.current = setTimeout(run, EDIT_SYNC_DELAY_MS)
  }, [run])

  return { syncing, error, requestSync, syncNow: run }
}
