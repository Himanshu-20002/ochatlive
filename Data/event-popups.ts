export type EventPopupFrequency = 'once-per-session' | 'once-per-day' | 'once-ever'

export type EventPopupItem = {
  id: string
  title: string
  subtitle?: string
  imageUrl: string
  ctaLabel: string
  ctaHref: string
  /**
   * 'poster': full ornate artwork with baked-in copy; real interactive close & CTA buttons
   *           are positioned cleanly over the artwork's close & CTA regions.
   * 'card':   artwork header + native text + native CTA button below.
   */
  layout: 'poster' | 'card'
  frequency: EventPopupFrequency
  enabled: boolean
  /** Optional ISO date strings (YYYY-MM-DD) to auto-schedule upcoming events */
  startsAt?: string
  endsAt?: string
}

/**
 * Upcoming & seasonal post-login event popups shown to logged-in users on /dashboard.
 * Add new events here (New Year, Valentine's, Holi, Live Party, etc.) and they will
 * automatically queue one after another after login.
 */
export const EVENT_POPUPS: EventPopupItem[] = [
  {
    id: 'christmas-2026',
    title: 'Merry Christmas',
    subtitle: 'May this Christmas bring happiness, peace and new joys to you and your loved ones.',
    imageUrl: '/images/events/christmas-event.jpg',
    ctaLabel: 'Celebrate Now',
    ctaHref: '/dashboard/rooms',
    layout: 'poster',
    frequency: 'once-per-session',
    enabled: true,
  },
]
