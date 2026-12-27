export type EventPopupFrequency = 'every-visit' | 'once-per-session' | 'once-per-day' | 'once-ever'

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
   * 'overlay-countdown': full artwork background with overlaid title, live countdown, and CTA.
   */
  layout: 'poster' | 'card' | 'overlay-countdown'
  frequency: EventPopupFrequency
  enabled: boolean
  /** Optional ISO date strings (YYYY-MM-DD) to auto-schedule upcoming events */
  startsAt?: string
  endsAt?: string
  /** Optional local/ISO target timestamp for a real-time countdown */
  countdownTargetAt?: string
  countdownLabel?: string
  countdownEndedLabel?: string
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
    frequency: 'every-visit',
    enabled: true,
  },
  {
    id: 'new-year-2027',
    title: 'Happy New Year 2027',
    subtitle: 'Ring in 2027 live with friends, music, and party rooms on OChat!',
    imageUrl: '/images/events/new-year-event.jpg',
    ctaLabel: 'Join New Year Party',
    ctaHref: '/dashboard/rooms',
    layout: 'overlay-countdown',
    frequency: 'every-visit',
    enabled: true,
    countdownTargetAt: '2027-01-01T00:00:00',
    countdownLabel: 'Countdown to 2027',
    countdownEndedLabel: '🎉 Happy New Year 2027!',
  },
]
