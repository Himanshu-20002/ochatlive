import { AnimatePresence, motion } from 'framer-motion'
import { MicOff, Plus } from 'lucide-react'
import Image from 'next/image'
import { memo } from 'react'

import { OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { THRONE_IMAGES, type PartySeat } from '@/Data/game-party-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { cn } from '@/lib/utils'

type ThroneSeatProps = {
  seat: PartySeat
  onSelect: (seat: PartySeat) => void
  activeEmoji?: string | null
}

export const ThroneSeat = memo(function ThroneSeat({
  seat,
  onSelect,
  activeEmoji = null,
}: ThroneSeatProps) {
  const occupant = seat.occupant

  if (!occupant) {
    return (
      <button
        type="button"
        onClick={() => onSelect(seat)}
        aria-label={`Take seat ${seat.seatNumber}`}
        className="group flex flex-col items-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        <div className="relative flex h-[80px] w-[68px] items-center justify-center sm:h-[86px] sm:w-[74px]">
          {/* Always-visible Royal Throne chair for open seats */}
          <Image
            src={THRONE_IMAGES.boy}
            alt=""
            fill
            loading="eager"
            decoding="async"
            sizes="74px"
            className="pointer-events-none object-contain opacity-80 transition-transform duration-150 group-hover:scale-105 group-hover:opacity-100"
          />

          {/* Plus button nestled right on the empty chair backrest */}
          <span className="relative z-10 -mt-2.5 grid size-7 place-items-center rounded-full border border-amber-200/60 bg-night-deep/80 text-amber-200 shadow-sm transition-transform duration-150 group-hover:scale-110 group-hover:border-amber-300 group-hover:bg-amber-400/25 group-active:scale-95 sm:size-7.5">
            <Plus className="size-3.5 stroke-[2.8]" aria-hidden="true" />
          </span>
        </div>

        <span className="text-[9.5px] font-semibold text-surface/65">{seat.seatNumber}</span>
      </button>
    )
  }

  const throneSrc = THRONE_IMAGES[occupant.gender]
  const isGirl = occupant.gender === 'girl'
  const isSpeaking = Boolean(occupant.isSpeaking && !occupant.isMuted)

  return (
    <button
      type="button"
      onClick={() => onSelect(seat)}
      aria-label={`${occupant.name} on ${isGirl ? 'pink' : 'purple'} throne`}
      className="group flex flex-col items-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
    >
      <div className="relative flex h-[80px] w-[68px] items-center justify-center sm:h-[86px] sm:w-[74px]">
        {/* Subtle spotlight / speaking glow behind throne */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-1 rounded-full blur-sm transition-opacity',
            isGirl ? 'bg-pink-400/40' : 'bg-purple-400/45',
            occupant.isSpeaking ? 'animate-pulse opacity-100' : 'opacity-35',
          )}
        />

        {/* Custom Purple (Boys) or Pink (Girls) Royal Throne */}
        <Image
          src={throneSrc}
          alt=""
          fill
          loading="eager"
          decoding="async"
          sizes="74px"
          className="pointer-events-none object-contain transition-transform duration-150 group-hover:scale-105"
        />

        {/* Player portrait nestled cleanly inside the throne backrest */}
        <span className="relative z-10 -mt-2.5 block size-7 sm:size-7.5">
          {isSpeaking && (
            <span
              aria-hidden="true"
              className={cn(
                'animate-fx-rose-pulse pointer-events-none absolute -inset-1.5 rounded-full border-2',
                isGirl ? 'border-pink-300/85' : 'border-emerald-300/85',
              )}
            />
          )}
          <OfficialAvatarFrame
            tier={occupant.officialTier}
            className="size-full"
            frameClassName="h-[155%] w-[155%]"
          >
            <span
              className={cn(
                'relative block size-full overflow-hidden rounded-full ring-[1.5px] shadow-card transition-transform duration-200 group-hover:scale-105',
                isSpeaking
                  ? isGirl
                    ? 'ring-pink-300 shadow-[0_0_12px_rgba(244,114,182,0.95)]'
                    : 'ring-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.95)]'
                  : 'ring-white/90',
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
                    className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-full bg-black/40 text-2xl backdrop-blur-[1px]"
                  >
                    {activeEmoji}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </OfficialAvatarFrame>
        </span>

        {occupant.isMuted && (
          <span
            aria-label="Muted"
            className="absolute right-0.5 bottom-0.5 z-20 grid size-4 place-items-center rounded-full bg-night-deep/90 text-rose-400 ring-1 ring-white/30"
          >
            <MicOff className="size-2.5" aria-hidden="true" />
          </span>
        )}
      </div>

      {/* Crisp single-line name */}
      <span className="inline-flex max-w-[60px] items-center gap-0.5 truncate text-[10px] font-bold text-surface">
        {occupant.isSpeaking && (
          <span
            aria-hidden="true"
            className={cn('size-1.5 shrink-0 animate-pulse rounded-full', isGirl ? 'bg-pink-400' : 'bg-amber-300')}
          />
        )}
        <span className="truncate">{occupant.name}</span>
      </span>
    </button>
  )
})
