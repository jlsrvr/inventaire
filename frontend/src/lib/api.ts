const SAME_ORIGIN_AS_FRONTEND = ''

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? SAME_ORIGIN_AS_FRONTEND
