import { QUANTITY_DECIMAL_PLACES, roundQuantity } from '../db'

const formatter = new Intl.NumberFormat('fr', { maximumFractionDigits: QUANTITY_DECIMAL_PLACES })

export function formatQuantity(quantity: number): string {
  return formatter.format(quantity)
}

export function toEditableQuantity(quantity: number): string {
  return String(quantity).replace('.', ',')
}

export function parseQuantity(text: string): number | null {
  const normalised = text.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(normalised)) return null
  return roundQuantity(Number(normalised))
}
