import { db, getMeta, setMeta, type LocalItem } from '../db'
import { normalise } from './normalise'
import type { ItemChange, ServerItem, SyncResponse } from '../api/types'
import { API_URL } from './api'

export class Unauthorized extends Error {}

export const LAST_SYNCED_AT = 'lastSyncedAt'

export const MAX_CHANGES_PER_SYNC = 500

type SnapshottedUpdatedAtById = Map<string, string>

function toItemChange(row: LocalItem): ItemChange {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    category: row.category as ItemChange['category'],
    quantity: row.quantity,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
  }
}

function isStillTheSnapshottedVersion(
  local: LocalItem | undefined,
  snapshot: SnapshottedUpdatedAtById,
): boolean {
  return local?.dirty === 1 && local.updated_at === snapshot.get(local.id)
}

function isDirtyAndNoLongerTheVersionSent(
  local: LocalItem | undefined,
  snapshot: SnapshottedUpdatedAtById,
): boolean {
  return local?.dirty === 1 && local.updated_at !== snapshot.get(local.id)
}

async function replaceLocalRowsWithReturnedOnes(
  returned: ServerItem[],
  snapshot: SnapshottedUpdatedAtById,
): Promise<void> {
  for (const item of returned) {
    const local = await db.items.get(item.id)
    if (isDirtyAndNoLongerTheVersionSent(local, snapshot)) continue
    await db.items.put({
      ...item,
      unit: item.unit ?? null,
      search_name: normalise(item.name),
      dirty: 0,
    })
  }
}

async function clearSnapshottedOutboxRows(
  snapshot: SnapshottedUpdatedAtById,
): Promise<void> {
  for (const id of snapshot.keys()) {
    const local = await db.items.get(id)
    if (isStillTheSnapshottedVersion(local, snapshot)) {
      await db.items.update(id, { dirty: 0, synced_quantity: undefined })
    }
  }
}

async function saveCursor(cursor: number): Promise<void> {
  await setMeta('cursor', cursor)
}

async function syncOneBatch(baseUrl: string): Promise<number> {
  const token = await getMeta<string>('token')
  if (!token) throw new Error('not enrolled')

  const since = (await getMeta<number>('cursor')) ?? 0
  const outbox = await db.items.where('dirty').equals(1).limit(MAX_CHANGES_PER_SYNC).toArray()
  const snapshot: SnapshottedUpdatedAtById = new Map(outbox.map((row) => [row.id, row.updated_at]))

  const res = await fetch(`${baseUrl}/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ since, changes: outbox.map(toItemChange) }),
  })
  if (res.status === 401) throw new Unauthorized()
  if (!res.ok) throw new Error(`sync failed: ${res.status}`)
  const body: SyncResponse = await res.json()

  await db.transaction('rw', db.items, db.meta, async () => {
    await replaceLocalRowsWithReturnedOnes(body.changes, snapshot)
    await clearSnapshottedOutboxRows(snapshot)
    await saveCursor(body.cursor)
  })

  return outbox.length
}

async function syncUntilOutboxDrained(baseUrl: string): Promise<void> {
  let outboxMayHaveMore: boolean
  do {
    const sentCount = await syncOneBatch(baseUrl)
    outboxMayHaveMore = sentCount === MAX_CHANGES_PER_SYNC
  } while (outboxMayHaveMore)
}

let syncInFlight: Promise<void> | null = null
let anotherRoundRequestedDuringSync = false

export function sync(baseUrl: string = API_URL): Promise<void> {
  if (syncInFlight) {
    anotherRoundRequestedDuringSync = true
    return syncInFlight
  }
  syncInFlight = (async () => {
    try {
      do {
        anotherRoundRequestedDuringSync = false
        await syncUntilOutboxDrained(baseUrl)
      } while (anotherRoundRequestedDuringSync)
      await setMeta(LAST_SYNCED_AT, new Date().toISOString())
    } finally {
      syncInFlight = null
      anotherRoundRequestedDuringSync = false
    }
  })()
  return syncInFlight
}
