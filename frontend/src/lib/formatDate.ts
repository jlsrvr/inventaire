const time = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat('fr', { weekday: 'long' })
const dayMonth = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long' })
const dayMonthYear = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long', year: 'numeric' })

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

const MS_PER_DAY = 86_400_000

function calendarDaysBetween(earlier: Date, later: Date): number {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / MS_PER_DAY)
}

export function formatRelativeMoment(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString)
  const daysAgo = calendarDaysBetween(date, now)
  const at = `à ${time.format(date)}`
  if (daysAgo <= 0) return `aujourd’hui ${at}`
  if (daysAgo === 1) return `hier ${at}`
  if (daysAgo < 7) return `${weekday.format(date)} ${at}`
  const day = date.getFullYear() === now.getFullYear() ? dayMonth : dayMonthYear
  return `le ${day.format(date)} ${at}`
}

export function formatShortMoment(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString)
  return startOfDay(date) === startOfDay(now) ? time.format(date) : formatRelativeMoment(isoString, now)
}
