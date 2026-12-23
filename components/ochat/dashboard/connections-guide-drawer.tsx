'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Crown, Heart, Radio, Shield, Sparkles, Users, X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/utils'

type ConnectionsGuideDrawerProps = {
  open: boolean
  onClose: () => void
  currentCount: number
  maxCount?: number
}

const CONNECTION_TYPES = [
  {
    id: 'LOVER',
    title: 'Lover',
    slots: '1 Exclusive Slot',
    tagline: 'Your #1 special person on OchatLive',
    perks: ['Exclusive Couple badge on both profiles', 'Highlighted in Match tab & Live Rooms'],
    icon: Heart,
    cardClass:
      'border-rose-200/90 bg-gradient-to-br from-rose-50/95 via-pink-50/80 to-white',
    iconClass:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-[0_6px_16px_rgba(244,63,94,0.32)]',
    pillClass: 'bg-rose-100 text-rose-700',
  },
  {
    id: 'FRIEND',
    title: 'Friend',
    slots: '1 Slot',
    tagline: 'Your closest bestie you vibe and game with daily',
    perks: ['Friend tag shown on profile & DMs', 'Instant visibility in Friends chat filter'],
    icon: Users,
    cardClass:
      'border-purple-200/90 bg-gradient-to-br from-purple-50/95 via-fuchsia-50/65 to-white',
    iconClass:
      'bg-gradient-to-br from-lavender to-purple-600 text-white shadow-[0_6px_16px_rgba(147,51,234,0.28)]',
    pillClass: 'bg-purple-100 text-plum-text',
  },
  {
    id: 'BRO',
    title: 'Bro',
    slots: '1 Slot',
    tagline: 'Your ride-or-die brother in rooms & games',
    perks: ['Bro shield badge on profile cards', 'Featured together on your Connections wall'],
    icon: Shield,
    cardClass:
      'border-amber-200/90 bg-gradient-to-br from-amber-50/95 via-orange-50/65 to-white',
    iconClass:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_6px_16px_rgba(245,158,11,0.3)]',
    pillClass: 'bg-amber-100 text-amber-800',
  },
  {
    id: 'SIS',
    title: 'Sis',
    slots: '1 Slot',
    tagline: 'Your closest sister & trusted inner circle',
    perks: ['Sis sparkle badge on profile cards', 'Featured together on your Connections wall'],
    icon: Sparkles,
    cardClass:
      'border-pink-200/90 bg-gradient-to-br from-pink-50/95 via-rose-50/65 to-white',
    iconClass:
      'bg-gradient-to-br from-pink-400 to-rose-500 text-white shadow-[0_6px_16px_rgba(236,72,153,0.3)]',
    pillClass: 'bg-pink-100 text-pink-700',
  },
] as const

export function ConnectionsGuideDrawer({
  open,
  onClose,
  currentCount,
  maxCount = 4,
}: ConnectionsGuideDrawerProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="connections-guide-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="OchatLive Connections"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-[#14081f]/55 backdrop-blur-[2px]"
        >
          <motion.div
            key="connections-guide-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-x border-t border-line bg-surface shadow-lavender"
          >
            {/* Drag Handle */}
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 pt-1 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-xl font-bold tracking-tight text-ink">
                    Platform Connections
                  </h2>
                  <span className="rounded-full bg-lavender/14 px-2 py-0.5 text-[11px] font-extrabold text-plum-text tabular-nums">
                    {currentCount}/{maxCount}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Bonds you can unlock & showcase on your OchatLive profile
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close connections guide"
                className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink-soft transition hover:bg-canvas hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Connection Types */}
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {CONNECTION_TYPES.map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-[20px] border p-3.5 shadow-[0_2px_10px_rgba(45,25,75,0.04)]',
                      item.cardClass,
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          'grid size-10 shrink-0 place-items-center rounded-[14px]',
                          item.iconClass,
                        )}
                      >
                        <Icon className="size-5" aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h3 className="text-sm font-extrabold text-ink">{item.title}</h3>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-extrabold',
                              item.pillClass,
                            )}
                          >
                            {item.slots}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-soft">{item.tagline}</p>

                        <ul className="mt-2 space-y-1">
                          {item.perks.map((perk) => (
                            <li
                              key={perk}
                              className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/85"
                            >
                              <Sparkles className="size-3 shrink-0 text-lavender" aria-hidden="true" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )
              })}

              {/* How to Unlock Tip */}
              <div className="flex items-center gap-2.5 rounded-[18px] bg-canvas px-3.5 py-2.5 text-[11px] text-ink-soft">
                <Crown className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span>
                  Meet people in <strong className="text-ink">Live Voice Rooms</strong> or{' '}
                  <strong className="text-ink">Chats</strong> — once both confirm, your bond appears
                  on both profiles.
                </span>
              </div>

              <Link
                href="/dashboard/rooms"
                onClick={onClose}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-500 py-3 text-xs font-extrabold text-white shadow-[0_8px_22px_rgba(236,72,153,0.3)] transition hover:brightness-105 active:scale-[0.98]"
              >
                <Radio className="size-4" aria-hidden="true" />
                Explore Live Rooms to Connect
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
