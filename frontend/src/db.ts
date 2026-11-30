import Dexie, { type Table } from 'dexie'
import { normalise } from './lib/normalise'
import { DEFAULT_CATEGORY } from './lib/categories'

const PERMANENT_DATABASE_NAME = 'inventaire'

export const SEQ_NOT_YET_ASSIGNED_BY_SERVER = 0

type IndexableBoolean = 0 | 1

export interface LocalItem {
  id: string
  name: string
  search_name: string
  category: string
  quantity: number
  unit: string | null
  updated_at: string
  updated_by: string
  seq: number
  dirty: IndexableBoolean
  synced_quantity?: number
}

export interface MetaRow {
  key: string
  value: unknown
}

export class InventaireDB extends Dexie {
  items!: Table<LocalItem, string>
  meta!: Table<MetaRow, string>

  constructor(name = PERMANENT_DATABASE_NAME) {
    super(name)
    this.version(1).stores({
      items: 'id, search_name, seq, category, dirty',
      meta: 'key',
    })
  }
}

export const db = new InventaireDB()

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

function quantityBeforeFirstUnsentEdit(existing: LocalItem | undefined): number | undefined {
  if (!existing) return undefined
  const alreadyHasUnsentEdits = existing.dirty === 1
  return alreadyHasUnsentEdits ? existing.synced_quantity : existing.quantity
}

export const QUANTITY_DECIMAL_PLACES = 3
const QUANTITY_SCALE = 10 ** QUANTITY_DECIMAL_PLACES

export function roundQuantity(quantity: number): number {
  return Math.max(0, Math.round(quantity * QUANTITY_SCALE) / QUANTITY_SCALE)
}

export interface ItemInput {
  id?: string
  name: string
  category?: string
  quantity: number
  unit?: string | null
}

type EditableFields = Pick<LocalItem, 'name' | 'category' | 'quantity' | 'unit'>
const EDITABLE: (keyof EditableFields)[] = ['name', 'category', 'quantity', 'unit']

function cleanInput(input: ItemInput): EditableFields {
  return {
    name: input.name.trim(),
    category: input.category ?? DEFAULT_CATEGORY,
    quantity: roundQuantity(input.quantity),
    unit: input.unit?.trim() ? input.unit.trim() : null,
  }
}

function applyOnlyFieldsTheUserChanged(
  wanted: EditableFields,
  asOpenedInForm: EditableFields,
  storedNow: LocalItem,
): EditableFields {
  const next: EditableFields = { ...wanted }
  for (const field of EDITABLE) {
    const userLeftFieldUntouched = wanted[field] === asOpenedInForm[field]
    if (userLeftFieldUntouched) {
      ;(next as Record<string, unknown>)[field] = storedNow[field]
    }
  }
  return next
}

function changesNothing(next: EditableFields, existing: LocalItem): boolean {
  return EDITABLE.every((field) => next[field] === existing[field])
}

function inItemsTransaction(work: () => Promise<void>): Promise<void> {
  return db.transaction('rw', db.items, work)
}

export async function saveItem(
  input: ItemInput,
  updatedBy: string,
  asOpenedInForm?: EditableFields,
): Promise<string> {
  const id = input.id ?? crypto.randomUUID()
  const wanted = cleanInput(input)

  await inItemsTransaction(async () => {
    const existing = input.id ? await db.items.get(input.id) : undefined
    const next =
      existing && asOpenedInForm
        ? applyOnlyFieldsTheUserChanged(wanted, asOpenedInForm, existing)
        : wanted
    const isNoOpSave = existing !== undefined && changesNothing(next, existing)
    if (isNoOpSave) return

    await db.items.put({
      id,
      ...next,
      search_name: normalise(next.name),
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
      seq: existing?.seq ?? SEQ_NOT_YET_ASSIGNED_BY_SERVER,
      dirty: 1,
      synced_quantity: quantityBeforeFirstUnsentEdit(existing),
    })
  })
  return id
}

export async function adjustQuantity(
  id: string,
  delta: number,
  updatedBy: string,
): Promise<void> {
  await inItemsTransaction(async () => {
    const existing = await db.items.get(id)
    if (!existing) return
    const quantity = roundQuantity(existing.quantity + delta)
    if (quantity === existing.quantity) return
    await db.items.put({
      ...existing,
      quantity,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
      dirty: 1,
      synced_quantity: quantityBeforeFirstUnsentEdit(existing),
    })
  })
}
