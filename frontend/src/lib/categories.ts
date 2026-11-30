export const CATEGORIES = [
  'alimentation',
  'boissons',
  'entretien',
  'hygiene',
  'outils',
  'other',
] as const

export type CategorySlug = (typeof CATEGORIES)[number]

export const DEFAULT_CATEGORY: CategorySlug = 'other'
