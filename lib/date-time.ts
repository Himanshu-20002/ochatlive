const IST_TIME_ZONE = 'Asia/Kolkata'

const istShortDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const istShortTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const istBadgeDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const istDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIME_ZONE,
})

const istTimeInputFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/**
 * Formats an ISO timestamp as compact IST string, e.g. "27 Dec, 4:00 pm IST".
 */
export function formatEventStartIst(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${istShortDateTimeFormatter.format(date)} IST`
}

/**
 * Formats a compact IST label for top room badges, e.g. "27 Dec, 4:00 pm IST".
 */
export function formatEventBadgeIst(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${istBadgeDateTimeFormatter.format(date)} IST`
}

/**
 * Formats a start–end event window in IST, collapsing the end date when both fall on the same IST day.
 */
export function formatEventWindowIst(startsAtIso: string, endsAtIso: string): string {
  const start = new Date(startsAtIso)
  const end = new Date(endsAtIso)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ''

  const startStr = `${istShortDateTimeFormatter.format(start)} IST`
  const sameIstDay = istDateKeyFormatter.format(start) === istDateKeyFormatter.format(end)
  const endStr = sameIstDay
    ? `${istShortTimeFormatter.format(end)} IST`
    : `${istShortDateTimeFormatter.format(end)} IST`

  return `${startStr} – ${endStr}`
}

/**
 * Formats a Date into `YYYY-MM-DD` and `HH:mm` in IST for form `<input type="date">` / `<input type="time">`.
 */
export function toIstDateTimeInputs(date: Date): { date: string; time: string } {
  return {
    date: istDateKeyFormatter.format(date),
    time: istTimeInputFormatter.format(date),
  }
}

/**
 * Parses `YYYY-MM-DD` and `HH:mm` explicitly in IST (+05:30) regardless of the user's browser timezone.
 */
export function parseIstDateTimeInput(dateStr: string, timeStr: string): number {
  if (!dateStr || !timeStr) return Number.NaN
  return Date.parse(`${dateStr}T${timeStr}:00+05:30`)
}
