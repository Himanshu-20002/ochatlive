import { MicOff, Plus } from 'lucide-react'
import Image from 'next/image'

import { THRONE_IMAGES, type PartySeat } from '@/Data/game-party-dummy-data'
import { cn } from '@/lib/utils'

type ThroneSeatProps = {
  seat: PartySeat
  onSelect: (seat: PartySeat) => void
}

export function ThroneSeat({ seat, onSelect }: ThroneSeatProps) {
  const occupant = seat.occupant

  if (!occupant) {
    return (
      <button
        type="button"
        onClick={() => onSelect(seat)}
        aria-label={`Take seat ${seat.seatNumber}`}
        className="group flex flex-col items-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        <span className="grid h-[80px] place-items-center sm:h-[86px]">
          <span className="relative grid size-14 place-items-center rounded-full border border-dashed border-white/25 bg-white/8 text-surface/55 backdrop-blur-xs transition-all group-hover:border-amber-300/60 group-hover:bg-white/15 group-hover:text-amber-200 group-active:scale-95 sm:size-[60px]">
            <Plus className="size-4.5 transition-transform group-hover:scale-110" />
          </span>
        </span>
        <span className="text-[9px] font-medium text-surface/50">{seat.seatNumber}</span>
      </button>
    )
  }

  const throneSrc = THRONE_IMAGES[occupant.gender]
  const isGirl = occupant.gender === 'girl'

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
          decoding="sync"
          sizes="74px"
          className="pointer-events-none object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-105"
        />

        {/* Player portrait nestled cleanly inside the throne backrest */}
        <span
          className={cn(
            'relative z-10 -mt-2.5 block size-7 overflow-hidden rounded-full ring-[1.5px] shadow-card transition-transform duration-200 group-hover:scale-105 sm:size-7.5',
            occupant.isSpeaking
              ? isGirl
                ? 'ring-pink-300 shadow-[0_0_10px_rgba(244,114,182,0.9)]'
                : 'ring-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.9)]'
              : 'ring-white/90',
          )}
        >
          <img
            src={occupant.avatar}
            alt={occupant.name}
            className="h-full w-full object-cover"
          />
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
      <span className="inline-flex max-w-[60px] items-center gap-0.5 truncate text-[10px] font-bold text-surface drop-shadow-xs">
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
}
