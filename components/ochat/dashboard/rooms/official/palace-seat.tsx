'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Crown, Lock, MicOff, Plus } from 'lucide-react'
import { memo } from 'react'

import { OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import type { OfficialSeat } from '@/Data/official-chat-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { cn } from '@/lib/utils'

type PalaceSeatProps = {
  seat: OfficialSeat
  onClick: (seat: OfficialSeat) => void
  entranceDelay?: string
  locked?: boolean
  activeEmoji?: string | null
}

export const PalaceSeat = memo(function PalaceSeat({
  seat,
  onClick,
  entranceDelay,
  locked = false,
  activeEmoji = null,
}: PalaceSeatProps) {
  const { occupant, tier, label } = seat
  const isVip = tier === 'vip'
  const isSpeaking = Boolean(occupant?.isSpeaking && !occupant?.isMuted)

  return (
    <div
      style={entranceDelay ? { animationDelay: entranceDelay } : undefined}
      className="animate-palace-seat"
    >
      <button
      type="button"
      onClick={() => onClick(seat)}
      aria-label={
        occupant
          ? `${occupant.name} on ${isVip ? label : `Seat ${seat.seatNumber}`}`
          : `Take ${isVip ? label : `Seat ${seat.seatNumber}`}`
      }
      className={cn(
        'group relative flex flex-col items-center select-none transition-transform duration-150 hover:scale-[1.04] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300',
        isVip ? 'w-[86px] sm:w-[96px]' : 'w-[50px] sm:w-[56px]',
      )}
    >
      {/* Throne / Chair Graphic (exact image aspect ratio for dead-center avatar alignment) */}
      <div className={cn('relative w-full', isVip ? 'aspect-[320/399]' : 'aspect-[202/291]')}>
        <img
          src={isVip ? '/images/rooms/official-chat/vip-throne.webp' : '/images/rooms/official-chat/guest-chair.webp'}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none h-full w-full object-contain"
        />

        {/* Avatar or Empty Join Slot centered inside backrest */}
        <div
          className={cn(
            'absolute left-1/2 aspect-square -translate-x-1/2',
            isVip ? 'top-[23%] w-[56%]' : 'top-[24%] w-[70%]',
          )}
        >
          {isSpeaking && (
            <>
              <span
                aria-hidden="true"
                className="animate-fx-rose-pulse pointer-events-none absolute -inset-1.5 rounded-full border-2 border-emerald-300/80"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: '650ms' }}
                className="animate-fx-rose-pulse pointer-events-none absolute -inset-1 rounded-full border border-amber-300/75"
              />
            </>
          )}

          {occupant ? (
            <OfficialAvatarFrame
              tier={occupant.officialTier}
              className="h-full w-full"
              frameClassName="h-[146%] w-[146%]"
            >
              <div
                className={cn(
                  'relative h-full w-full overflow-hidden rounded-full border-2 shadow-sm',
                  isSpeaking
                    ? 'border-amber-300'
                    : occupant.isCurrentUser
                      ? 'border-emerald-300'
                      : 'border-amber-200/90',
                )}
              >
                <img
                  src={occupant.avatar}
                  alt={occupant.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                      e.currentTarget.src = PRESET_AVATARS[0].src
                    }
                  }}
                  className="h-full w-full object-cover"
                />
                <AnimatePresence>
                  {activeEmoji && (
                    <motion.span
                      key={activeEmoji}
                      initial={{ opacity: 0, scale: 0.4 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.75 }}
                      transition={{ duration: 0.25 }}
                      className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/40 text-2xl backdrop-blur-[1px] sm:text-3xl"
                    >
                      {activeEmoji}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </OfficialAvatarFrame>
          ) : (
            <div className="grid h-full w-full place-items-center">
              <span
                className={cn(
                  'grid place-items-center rounded-full border-2 border-amber-300/85 bg-[#2b1742]/85 text-amber-200 shadow-md transition-transform group-hover:scale-110 group-hover:bg-[#3a1f5c]',
                  isVip ? 'size-9 sm:size-10' : 'size-6 sm:size-6.5',
                )}
              >
                {locked ? (
                  <Lock className={cn('stroke-[2.3]', isVip ? 'size-4' : 'size-3')} aria-hidden="true" />
                ) : (
                  <Plus className={cn('stroke-[2.5]', isVip ? 'size-4.5' : 'size-3.5')} aria-hidden="true" />
                )}
              </span>
            </div>
          )}

          {/* Muted mic indicator */}
          {occupant?.isMuted && (
            <span
              aria-label="Muted"
              className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-rose-500 text-white ring-1 ring-[#211a36]"
            >
              <MicOff className="size-2.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </div>

      {/* Royal Banner / Seat Nameplate */}
      {isVip ? (
        <div className="-mt-3.5 relative z-10 flex max-w-[106px] items-center gap-1 rounded-full border border-amber-100/80 bg-gradient-to-b from-amber-200 via-amber-300 to-amber-500 px-2.5 py-0.5 shadow-[0_3px_8px_rgba(24,14,42,0.45)]">
          <Crown className="size-2.5 shrink-0 fill-[#4c1d3d] text-[#4c1d3d]" aria-hidden="true" />
          <span className="max-w-[84px] truncate text-[10px] font-extrabold text-[#351738]">
            {occupant ? occupant.name : label}
          </span>
        </div>
      ) : (
        <span
          className={cn(
            'mt-0.5 relative z-10 inline-flex max-w-full items-center rounded-full px-1.5 py-[2px] text-[9px] leading-none font-bold shadow-xs',
            occupant?.isCurrentUser
              ? 'bg-emerald-500 text-white'
              : occupant
                ? 'bg-[#21153b]/85 text-white/95'
                : 'bg-[#21153b]/65 text-amber-200/90',
          )}
        >
          <span className="max-w-[44px] truncate">{occupant ? occupant.name : `#${seat.seatNumber}`}</span>
        </span>
      )}
      </button>
    </div>
  )
})
