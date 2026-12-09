'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const DASHBOARD_ROUTES = [
  '/dashboard',
  '/dashboard/rooms',
  '/dashboard/reels',
  '/dashboard/chat',
  '/dashboard/profile',
  '/dashboard/rooms/game-party',
]

const PRELOAD_IMAGES = [
  '/images/live-stage-bg.svg',
  '/images/blind-date-bg.jpg',
  '/images/live-room.png',
  '/images/gift-showcase.png',
  '/images/events/event-security.jpg',
  '/images/events/event-blind-date.jpg',
  '/images/events/event-cafe-date.jpg',
  '/images/rooms/official-chat-room.jpg',
  '/images/rooms/game-party-room.jpg',
  '/images/rooms/blind-date-room.jpg',
  '/images/rooms/throne-purple.webp',
  '/images/rooms/throne-pink.webp',
  '/images/stories/amara.jpg',
  '/images/stories/jessica.jpg',
  '/images/stories/micheal.jpg',
  '/images/stories/scarlett.jpg',
  '/images/stories/sofia.jpg',
  '/images/stories/jonah.jpg',
]

// Retain decoded Image instances in memory so rapid tab switches don't re-decode
const decodedCache: HTMLImageElement[] = []

export function DashboardPreloader() {
  const router = useRouter()

  useEffect(() => {
    for (const route of DASHBOARD_ROUTES) {
      router.prefetch(route)
    }

    const warmImages = () => {
      for (const src of PRELOAD_IMAGES) {
        const img = new window.Image()
        img.decoding = 'async'
        img.src = src
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {})
        }
        decodedCache.push(img)
      }
    }

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }

    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmImages, { timeout: 1200 })
      return () => win.cancelIdleCallback?.(id)
    }

    const timer = window.setTimeout(warmImages, 200)
    return () => window.clearTimeout(timer)
  }, [router])

  return null
}
