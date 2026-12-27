'use client'

import { memo } from 'react'

import { cn } from '@/lib/utils'

type SeatSpeakingWaveProps = {
  tone?: 'gold' | 'pink' | 'emerald'
}

const RING_TONE: Record<NonNullable<SeatSpeakingWaveProps['tone']>, string> = {
  gold: 'border-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.4)]',
  pink: 'border-pink-300/85 shadow-[0_0_12px_rgba(244,114,182,0.45)]',
  emerald: 'border-emerald-300/85 shadow-[0_0_12px_rgba(52,211,153,0.45)]',
}

const BAR_TONE: Record<NonNullable<SeatSpeakingWaveProps['tone']>, string> = {
  gold: 'bg-amber-300',
  pink: 'bg-pink-300',
  emerald: 'bg-emerald-300',
}

const BAR_DELAYS = ['0ms', '140ms', '280ms', '90ms'] as const

/**
 * Pure CSS GPU-composited speaking wave rings + equalizer bars.
 * Runs off the main thread at 120 FPS with zero JS animation overhead.
 */
export const SeatSpeakingWave = memo(function SeatSpeakingWave({
  tone = 'gold',
}: SeatSpeakingWaveProps) {
  return (
    <>
      <span
        aria-hidden="true"
        style={{ animation: 'ochat-wave-ring 1.25s cubic-bezier(0.22, 1, 0.36, 1) infinite' }}
        className={cn(
          'pointer-events-none absolute -inset-1 rounded-full border-2 will-change-transform',
          RING_TONE[tone],
        )}
      />
      <span
        aria-hidden="true"
        style={{ animation: 'ochat-wave-ring 1.25s cubic-bezier(0.22, 1, 0.36, 1) 550ms infinite' }}
        className={cn(
          'pointer-events-none absolute -inset-1 rounded-full border will-change-transform',
          RING_TONE[tone],
        )}
      />

      <span
        aria-label="Speaking"
        className="pointer-events-none absolute -bottom-1 left-1/2 z-20 flex h-3.5 -translate-x-1/2 items-center gap-[2px] rounded-full border border-white/25 bg-[#1a0f2e]/92 px-1.5 shadow-sm"
      >
        {BAR_DELAYS.map((delay, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{ animation: `ochat-wave-bar 560ms ease-in-out ${delay} infinite` }}
            className={cn('h-2 w-[2px] origin-center rounded-full will-change-transform', BAR_TONE[tone])}
          />
        ))}
      </span>
    </>
  )
})
