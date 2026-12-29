import { AnimatePresence, motion } from 'framer-motion'
import { Lock, Plus } from 'lucide-react'
import { memo } from 'react'

import { OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { THRONE_IMAGES, type PartySeat } from '@/Data/game-party-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { cn } from '@/lib/utils'
import { SeatSpeakingWave } from '../shared/seat-speaking-wave'

type ThroneSeatProps = {
  seat: PartySeat
  onSelect: (seat: PartySeat) => void
  isLocked?: boolean
  activeEmoji?: string | null
}

export const ThroneSeat = memo(function ThroneSeat({
  seat,
  onSelect,
  isLocked = false,
  activeEmoji = null,
}: ThroneSeatProps) {
  const occupant = seat.occupant

  if (!occupant) {
    return (
      <button
        type="button"
        onClick={() => onSelect(seat)}
        aria-label={`Take seat ${seat.seatNumber}`}
        className="group flex flex-col items-center gap-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        <div className="relative flex h-[74px] w-[70px] items-center justify-center sm:h-[78px] sm:w-[74px]">
          {/* Always-visible Royal Throne chair for open seats */}
          <img
            src={THRONE_IMAGES.boy}
            alt=""
            draggable={false}
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-80 transition-transform duration-150 group-hover:scale-105 group-hover:opacity-100"
          />

          {/* Plus or Lock button nestled right on the empty chair backrest */}
          <span
            className={cn(
              'relative z-10 -mt-1.5 grid size-9 place-items-center rounded-full border shadow-sm transition-transform duration-150 group-hover:scale-110 group-active:scale-95 sm:size-10',
              isLocked
                ? 'border-amber-300/75 bg-night-deep/90 text-amber-300'
                : 'border-amber-200/60 bg-night-deep/80 text-amber-200 group-hover:border-amber-300 group-hover:bg-amber-400/25',
            )}
          >
            {isLocked ? (
              <Lock className="size-4 stroke-[2.4]" aria-hidden="true" />
            ) : (
              <Plus className="size-4 stroke-[2.8]" aria-hidden="true" />
            )}
          </span>
        </div>

        <span className="relative z-10 -mt-2.5 text-[10px] leading-tight font-bold text-surface/80">{seat.seatNumber}</span>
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
      className="group flex flex-col items-center gap-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
    >
      <div className="relative flex h-[74px] w-[70px] items-center justify-center sm:h-[78px] sm:w-[74px]">
        {/* Zero-blur radial spotlight behind throne */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-1 rounded-full transition-opacity',
            isGirl
              ? 'bg-[radial-gradient(circle,rgba(244,114,182,0.38)_0%,transparent_70%)]'
              : 'bg-[radial-gradient(circle,rgba(192,132,252,0.4)_0%,transparent_70%)]',
            occupant.isSpeaking ? 'animate-pulse opacity-100' : 'opacity-45',
          )}
        />

        {/* Custom Purple (Boys) or Pink (Girls) Royal Throne */}
        <img
          src={throneSrc}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-transform duration-150 group-hover:scale-105"
        />

        {/* Larger player portrait nestled cleanly inside the throne backrest */}
        <span className="relative z-10 -mt-1.5 block size-10 sm:size-11">
          {isSpeaking && <SeatSpeakingWave tone={isGirl ? 'pink' : 'emerald'} />}
          <OfficialAvatarFrame
            tier={occupant.officialTier}
            className="size-full"
            frameClassName="h-[148%] w-[148%]"
          >
            <span
              className={cn(
                'relative block size-full overflow-hidden rounded-full ring-2 shadow-card transition-transform duration-200 group-hover:scale-105',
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
                decoding="async"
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
                    className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-full bg-black/45 text-2xl"
                  >
                    {activeEmoji}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </OfficialAvatarFrame>
        </span>
      </div>

      {/* Crisp single-line name */}
      <span className="relative z-10 -mt-2.5 inline-flex max-w-[68px] items-center gap-0.5 truncate text-[10.5px] leading-tight font-bold text-surface">
        <span className="truncate">{occupant.name}</span>
      </span>
    </button>
  )
})
