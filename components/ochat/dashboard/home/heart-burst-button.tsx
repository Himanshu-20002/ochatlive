'use client'

import { Flame, Heart, Sparkles, Star } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { cn } from '@/lib/utils'

type ParticleKind = 'heart' | 'sparkle' | 'star'

type HeartParticle = {
  id: number
  kind: ParticleKind
  colorClass: string
  sizeClass: string
  hxMid: number
  hxEnd: number
  hyEnd: number
  rot: number
  scale: number
  dur: number
}

const HEART_COLORS_TIER_1 = ['fill-rose-500 text-rose-500', 'fill-pink-400 text-pink-400']
const HEART_COLORS_TIER_2 = [
  'fill-rose-500 text-rose-500',
  'fill-pink-500 text-pink-500',
  'fill-amber-400 text-amber-400',
  'fill-fuchsia-500 text-fuchsia-500',
]
const HEART_COLORS_FEVER = [
  'fill-rose-500 text-rose-500',
  'fill-amber-400 text-amber-400',
  'fill-fuchsia-500 text-fuchsia-500',
  'fill-pink-400 text-pink-400',
  'fill-violet-500 text-violet-500',
]

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

type HeartBurstButtonProps = {
  onComboChange?: (combo: number) => void
}

export function HeartBurstButton({ onComboChange }: HeartBurstButtonProps) {
  const [particles, setParticles] = useState<HeartParticle[]>([])
  const [combo, setCombo] = useState(0)
  const [isPressed, setIsPressed] = useState(false)

  const idRef = useRef(0)
  const comboTimerRef = useRef<number | null>(null)
  const pressTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current)
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current)
    }
  }, [])

  const tier = combo >= 15 ? 4 : combo >= 9 ? 3 : combo >= 4 ? 2 : 1

  const handleTap = () => {
    const nextCombo = combo + 1
    setCombo(nextCombo)
    onComboChange?.(nextCombo)

    // Springy squish-and-tilt feedback
    setIsPressed(true)
    if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current)
    pressTimerRef.current = window.setTimeout(() => setIsPressed(false), 130)

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(nextCombo >= 15 ? [12, 20, 12] : 10)
    }

    // Reset combo after 1.4s of inactivity
    if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current)
    comboTimerRef.current = window.setTimeout(() => {
      setCombo(0)
      onComboChange?.(0)
    }, 1400)

    const nextTier = nextCombo >= 15 ? 4 : nextCombo >= 9 ? 3 : nextCombo >= 4 ? 2 : 1

    const count = nextTier === 4 ? 6 : nextTier === 3 ? 4 : nextTier === 2 ? 3 : 1
    const palette =
      nextTier >= 3 ? HEART_COLORS_FEVER : nextTier === 2 ? HEART_COLORS_TIER_2 : HEART_COLORS_TIER_1

    const created: HeartParticle[] = Array.from({ length: count }, (_, idx) => {
      const pid = ++idRef.current
      let kind: ParticleKind = 'heart'
      if (nextTier === 4 && idx % 3 === 1) kind = 'star'
      else if (nextTier >= 3 && idx % 2 === 1) kind = 'sparkle'

      const spread = nextTier === 4 ? 72 : nextTier === 3 ? 56 : nextTier === 2 ? 42 : 24
      const hxMid = randomBetween(-spread, spread * 0.45)
      const hxEnd = hxMid + randomBetween(-spread * 0.7, spread * 0.5)
      const hyEnd = randomBetween(nextTier >= 3 ? -250 : -200, nextTier >= 3 ? -160 : -130)
      const rot = randomBetween(-28, 28)
      const scale =
        kind === 'heart'
          ? randomBetween(nextTier >= 3 ? 0.95 : 0.85, nextTier === 4 ? 1.55 : 1.25)
          : randomBetween(0.8, 1.2)
      const dur = randomBetween(1.15, 1.65)

      const sizeClass =
        kind === 'heart'
          ? nextTier === 4 && idx === 0
            ? 'size-7'
            : idx === 0
              ? 'size-6'
              : 'size-4.5'
          : 'size-4'

      return {
        id: pid,
        kind,
        colorClass: pick(palette),
        sizeClass,
        hxMid,
        hxEnd,
        hyEnd,
        rot,
        scale,
        dur,
      }
    })

    setParticles((prev) => [...prev.slice(-36), ...created])

    const createdIds = new Set(created.map((p) => p.id))
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !createdIds.has(p.id)))
    }, 1750)
  }

  return (
    <div className="relative shrink-0">
      {/* Live combo badge floating above button when continuously tapping */}
      {combo >= 2 && (
        <div
          key={combo}
          aria-live="polite"
          className={cn(
            'animate-combo-pop pointer-events-none absolute -top-9 right-0 z-40 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-surface shadow-card',
            tier === 4
              ? 'bg-linear-to-r from-amber-500 via-rose-500 to-fuchsia-600'
              : tier === 3
                ? 'bg-linear-to-r from-rose-500 to-amber-500'
                : 'bg-rose-500',
          )}
        >
          {tier === 4 && <Flame className="size-3 fill-amber-200 text-amber-200" aria-hidden="true" />}
          {tier === 3 && <Sparkles className="size-3 text-amber-200" aria-hidden="true" />}
          <span>x{combo}</span>
          {tier === 4 && <span className="text-[9px] tracking-wider uppercase">HOT!</span>}
        </div>
      )}

      {/* Emitted hearts & sparkles launching straight out of the heart button */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-2 bottom-4 z-30 overflow-visible"
      >
        {particles.map((particle) => {
          const style = {
            '--hx-mid': `${particle.hxMid}px`,
            '--hx-end': `${particle.hxEnd}px`,
            '--hy-end': `${particle.hyEnd}px`,
            '--h-rot': `${particle.rot}deg`,
            '--h-scale': particle.scale,
            '--h-dur': `${particle.dur}s`,
          } as CSSProperties

          if (particle.kind === 'sparkle') {
            return (
              <Sparkles
                key={particle.id}
                style={style}
                className={cn('animate-heart-launch absolute drop-shadow-sm', particle.sizeClass, particle.colorClass)}
              />
            )
          }

          if (particle.kind === 'star') {
            return (
              <Star
                key={particle.id}
                style={style}
                className={cn('animate-heart-launch absolute drop-shadow-sm', particle.sizeClass, particle.colorClass)}
              />
            )
          }

          return (
            <Heart
              key={particle.id}
              style={style}
              className={cn('animate-heart-launch absolute drop-shadow-sm', particle.sizeClass, particle.colorClass)}
            />
          )
        })}
      </div>

      {/* Gamified squircle heart power-up button (no circle shockwave) */}
      <button
        type="button"
        onClick={handleTap}
        aria-label={combo > 1 ? `Send love, ${combo} combo` : 'Send a heart'}
        className={cn(
          'relative z-10 grid size-10 place-items-center overflow-hidden rounded-[14px] text-surface transition-all duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          tier >= 4 ? 'btn-gem-heart-fever' : 'btn-gem-heart',
          isPressed
            ? combo % 2 === 0
              ? 'scale-115 -rotate-6'
              : 'scale-115 rotate-6'
            : 'scale-100 hover:scale-105 hover:rotate-3 active:translate-y-0.5',
        )}
      >
        {/* Top-left glossy crystal glint */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1.5 h-1.5 w-3 -rotate-12 rounded-full bg-white/55 blur-[0.5px]"
        />
        {/* Animated shimmer on higher combos */}
        {tier >= 2 && (
          <span
            aria-hidden="true"
            className="animate-card-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-linear-to-r from-transparent via-white/40 to-transparent"
          />
        )}
        <Heart
          className={cn(
            'relative z-10 size-4.5 fill-surface drop-shadow-xs transition-transform duration-150',
            isPressed && 'scale-125',
            tier === 4 && 'animate-pulse',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}
