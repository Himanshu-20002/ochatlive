'use client'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { cn } from '@/lib/utils'

type LiveAvatarStackProps = {
  avatars: string[]
  totalCount?: number
  maxVisible?: number
  sizeClass?: string
  ringClass?: string
  emptyLabel?: string
}

export function LiveAvatarStack({
  avatars,
  totalCount,
  maxVisible = 4,
  sizeClass = 'size-5',
  ringClass = 'ring-1 ring-surface',
  emptyLabel,
}: LiveAvatarStackProps) {
  const visible = avatars.slice(0, maxVisible)
  const count = totalCount ?? avatars.length
  const overflow = Math.max(0, count - visible.length)

  if (visible.length === 0) {
    if (!emptyLabel) return null
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur-xs">
        <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
        {emptyLabel}
      </span>
    )
  }

  return (
    <div className="flex items-center">
      {visible.map((src, idx) => (
        <span
          key={`${src}-${idx}`}
          className={cn(
            'relative overflow-hidden rounded-full bg-night-deep shadow-xs',
            sizeClass,
            ringClass,
            idx > 0 && '-ml-1.5',
          )}
        >
          <img
            src={src || PRESET_AVATARS[0].src}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                e.currentTarget.src = PRESET_AVATARS[0].src
              }
            }}
            className="h-full w-full object-cover"
          />
        </span>
      ))}
      {overflow > 0 && (
        <span className="relative z-10 -ml-1 inline-flex h-5 items-center rounded-full border border-surface bg-linear-to-r from-fuchsia-500 to-rose-500 px-1.5 text-[9px] font-black text-surface shadow-xs tabular-nums">
          +{overflow}
        </span>
      )}
    </div>
  )
}
