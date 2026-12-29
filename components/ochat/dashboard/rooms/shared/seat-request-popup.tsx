'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Armchair, Check, X } from 'lucide-react'
import { memo } from 'react'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { cn } from '@/lib/utils'

export type SeatRequestItem = {
  userId: string
  name: string
  avatar: string
  gender: 'boy' | 'girl'
  seatNumber?: number
  requestedAt: number
}

type TakeMicButtonProps = {
  requested: boolean
  onClick: () => void
  className?: string
}

/**
 * Purple circular "Take Mic" floating button matching the approved design,
 * shown to unseated users when all empty seats are locked.
 */
export const TakeMicButton = memo(function TakeMicButton({
  requested,
  onClick,
  className,
}: TakeMicButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={requested ? 'Cancel mic request' : 'Request to take mic'}
      className={cn(
        'pointer-events-auto relative flex flex-col items-center transition-transform active:scale-95',
        className,
      )}
    >
      <span
        className={cn(
          'grid size-11 place-items-center rounded-full bg-gradient-to-b from-violet-400 to-purple-600 text-white shadow-[0_8px_22px_rgba(139,92,246,0.5)] ring-2 ring-white/25 transition hover:brightness-110',
          requested && 'animate-pulse ring-amber-300/75',
        )}
      >
        <Armchair className="size-5 fill-white/95" aria-hidden="true" />
      </span>
      <span className="-mt-2 rounded-full bg-black/90 px-2.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-white shadow-md">
        {requested ? 'Requested' : 'Take Mic'}
      </span>
    </button>
  )
})

type SeatRequestPopupProps = {
  requests: SeatRequestItem[]
  onRespond: (userId: string, approve: boolean) => void
}

/**
 * Compact admin-only popup showing pending mic/seat requests for approval.
 */
export const SeatRequestPopup = memo(function SeatRequestPopup({
  requests,
  onRespond,
}: SeatRequestPopupProps) {
  const active = requests[0] ?? null

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key={active.userId}
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-amber-300/40 bg-[#231438]/95 px-3 py-2 text-surface shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <img
            src={active.avatar || PRESET_AVATARS[0].src}
            alt={active.name}
            className="size-9 shrink-0 rounded-full border border-white/20 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-extrabold text-surface">
              {active.name}
              {requests.length > 1 && (
                <span className="ml-1.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                  +{requests.length - 1}
                </span>
              )}
            </p>
            <p className="text-[10px] font-medium text-surface/70">
              {active.seatNumber ? `Requesting Seat ${active.seatNumber}` : 'Requesting a mic seat'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRespond(active.userId, false)}
              aria-label={`Decline ${active.name}`}
              className="grid size-7 place-items-center rounded-full border border-rose-300/35 bg-rose-500/20 text-rose-200 transition hover:bg-rose-500/30 active:scale-95"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRespond(active.userId, true)}
              aria-label={`Approve ${active.name}`}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-500 px-2.5 text-[10px] font-black text-white shadow-sm transition hover:bg-emerald-400 active:scale-95"
            >
              <Check className="size-3.5" aria-hidden="true" />
              Allow
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})
