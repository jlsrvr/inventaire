import { strings } from '../strings'
import { SEQ_NOT_YET_ASSIGNED_BY_SERVER, type LocalItem } from '../db'
import { formatQuantity } from './formatQuantity'

export function describeChange(item: LocalItem): string {
  if (item.seq === SEQ_NOT_YET_ASSIGNED_BY_SERVER) return strings.changeNew
  const quantityBeforeUnsentEdits = item.synced_quantity
  if (quantityBeforeUnsentEdits === undefined || quantityBeforeUnsentEdits === item.quantity) return strings.changeEdited
  return strings.changeQuantity(formatQuantity(quantityBeforeUnsentEdits), formatQuantity(item.quantity), item.unit)
}
