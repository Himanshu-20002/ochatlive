'use client'

import { Flame, Heart, Sparkles, Star } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { getGlobalChatSocket } from '@/lib/home-client'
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

const MIN_HOLD_MS = 180
const MAX_HOLD_MS = 4000
const MAX_CHARGE_SCALE = 5.6
const MAX_PARTICLES_REMOTE = 22
const MAX_PARTICLES_LOCAL = 30

type RemoteHeartBurst = {
  id: string
  userId: string
  name: string
  avatar: string
  combo: number
  tier: 1 | 2 | 3 | 4
  count: number
  chargeScale?: number
  ts: number
}

export function HeartBurstButton({ onComboChange }: HeartBurstButtonProps) {
  const [particles, setParticles] = useState<HeartParticle[]>([])
  const [combo, setCombo] = useState(0)
  const [isPressed, setIsPressed] = useState(false)
  const [isRemotePulse, setIsRemotePulse] = useState(false)
  const [isCharging, setIsCharging] = useState(false)

  const idRef = useRef(0)
  const comboTimerRef = useRef<number | null>(null)
  const pressTimerRef = useRef<number | null>(null)
  const remotePulseTimerRef = useRef<number | null>(null)
  const particleTimersRef = useRef<Set<number>>(new Set())
  const lastEmitAtRef = useRef(0)
  const holdStartRef = useRef<number | null>(null)
  const holdRafRef = useRef<number | null>(null)
  const isChargingRef = useRef(false)
  const maxBuzzDoneRef = useRef(false)
  const chargePreviewRef = useRef<HTMLDivElement | null>(null)

  const pushParticles = (created: HeartParticle[], ttlMs: number, cap: number) => {
    setParticles((prev) => [...prev.slice(-cap), ...created])
    const createdIds = new Set(created.map((p) => p.id))
    const tid = window.setTimeout(() => {
      particleTimersRef.current.delete(tid)
      setParticles((prev) => prev.filter((p) => !createdIds.has(p.id)))
    }, ttlMs)
    particleTimersRef.current.add(tid)
  }

  const spawnParticles = (nextTier: 1 | 2 | 3 | 4, count: number, isRemote = false) => {
    const palette =
      nextTier >= 3 ? HEART_COLORS_FEVER : nextTier === 2 ? HEART_COLORS_TIER_2 : HEART_COLORS_TIER_1

    const created: HeartParticle[] = Array.from({ length: count }, (_, idx) => {
      const pid = ++idRef.current
      let kind: ParticleKind = 'heart'
      if (nextTier === 4 && idx % 3 === 1) kind = 'star'
      else if (nextTier >= 3 && idx % 2 === 1) kind = 'sparkle'

      // Remote bursts drift gracefully inward (negative X) so nothing clips off the right edge
      const hxMid = isRemote
        ? randomBetween(-38, -8)
        : randomBetween(-(nextTier === 4 ? 72 : nextTier === 3 ? 56 : nextTier === 2 ? 42 : 24), 10)
      const hxEnd = isRemote
        ? hxMid + randomBetween(-18, 12)
        : hxMid + randomBetween(-32, 16)
      const hyEnd = isRemote
        ? randomBetween(-230, -145)
        : randomBetween(nextTier >= 3 ? -250 : -200, nextTier >= 3 ? -160 : -130)
      const rot = isRemote ? randomBetween(-20, 20) : randomBetween(-28, 28)
      const scale = isRemote
        ? randomBetween(0.75, 1.2)
        : kind === 'heart'
          ? randomBetween(nextTier >= 3 ? 0.95 : 0.85, nextTier === 4 ? 1.55 : 1.25)
          : randomBetween(0.8, 1.2)
      const dur = isRemote ? randomBetween(1.4, 2.0) : randomBetween(1.15, 1.65)

      const sizeClass =
        kind === 'heart'
          ? isRemote
            ? idx === 0
              ? 'size-5.5'
              : 'size-4.5'
            : nextTier === 4 && idx === 0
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

    pushParticles(created, 2100, isRemote ? MAX_PARTICLES_REMOTE : MAX_PARTICLES_LOCAL)
  }

  const spawnChargedHeart = (scale: number) => {
    const pid = ++idRef.current
    const ratio = Math.min(1, Math.max(0, (scale - 1.1) / (MAX_CHARGE_SCALE - 1.1)))
    const colorClass =
      ratio >= 0.75
        ? 'fill-rose-500 text-rose-400'
        : ratio >= 0.35
          ? 'fill-pink-500 text-rose-400'
          : 'fill-rose-500 text-rose-500'

    const heart: HeartParticle = {
      id: pid,
      kind: 'heart',
      colorClass,
      sizeClass: 'size-8',
      hxMid: randomBetween(-28, -8),
      hxEnd: randomBetween(-38, -6),
      hyEnd: randomBetween(-270, -210),
      rot: randomBetween(-12, 12),
      scale,
      dur: Number((2.0 + ratio * 0.6).toFixed(2)),
    }

    pushParticles([heart], 2750, MAX_PARTICLES_REMOTE)
  }

  useEffect(() => {
    const socket = getGlobalChatSocket()
    const onRemoteBurst = (burst: RemoteHeartBurst) => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (typeof burst?.chargeScale === 'number' && burst.chargeScale > 1.05) {
        const clamped = Math.min(MAX_CHARGE_SCALE, Math.max(1.1, burst.chargeScale))
        spawnChargedHeart(clamped)
      } else {
        const safeTier: 1 | 2 | 3 | 4 =
          burst?.tier === 4 || burst?.tier === 3 || burst?.tier === 2 ? burst.tier : 1
        const safeCount = safeTier >= 3 ? 2 : 1
        spawnParticles(safeTier, safeCount, true)
      }

      setIsRemotePulse(true)
      if (remotePulseTimerRef.current) window.clearTimeout(remotePulseTimerRef.current)
      remotePulseTimerRef.current = window.setTimeout(() => setIsRemotePulse(false), 180)
    }

    socket?.on('heart:burst', onRemoteBurst)
    return () => {
      socket?.off('heart:burst', onRemoteBurst)
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current)
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current)
      if (remotePulseTimerRef.current) window.clearTimeout(remotePulseTimerRef.current)
      if (holdRafRef.current) window.cancelAnimationFrame(holdRafRef.current)
      for (const tid of particleTimersRef.current) {
        window.clearTimeout(tid)
      }
      particleTimersRef.current.clear()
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

    const nextTier: 1 | 2 | 3 | 4 =
      nextCombo >= 15 ? 4 : nextCombo >= 9 ? 3 : nextCombo >= 4 ? 2 : 1
    const count = nextTier === 4 ? 6 : nextTier === 3 ? 4 : nextTier === 2 ? 3 : 1
    spawnParticles(nextTier, count)

    // Broadcast globally (throttled ~180ms so rapid taps stay smooth)
    const now = Date.now()
    if (now - lastEmitAtRef.current >= 180) {
      lastEmitAtRef.current = now
      const socket = getGlobalChatSocket()
      if (socket?.connected) {
        socket.emit('heart:send', {
          combo: nextCombo,
          count: Math.min(4, count),
        })
      }
    }
  }

  const stopHoldLoop = () => {
    if (holdRafRef.current) {
      window.cancelAnimationFrame(holdRafRef.current)
      holdRafRef.current = null
    }
    if (isChargingRef.current) {
      isChargingRef.current = false
      setIsCharging(false)
    }
    if (chargePreviewRef.current) {
      chargePreviewRef.current.style.transform = 'scale(0.4)'
      chargePreviewRef.current.style.opacity = '0'
    }
  }

  const handlePointerDown = () => {
    holdStartRef.current = performance.now()
    maxBuzzDoneRef.current = false
    setIsPressed(true)

    const tick = () => {
      if (holdStartRef.current === null) return
      const heldMs = performance.now() - holdStartRef.current
      if (heldMs >= MIN_HOLD_MS) {
        if (!isChargingRef.current) {
          isChargingRef.current = true
          setIsCharging(true)
        }
        const ratio = Math.min(1, (heldMs - MIN_HOLD_MS) / (MAX_HOLD_MS - MIN_HOLD_MS))
        const scale = 1.0 + ratio * 3.8
        if (chargePreviewRef.current) {
          chargePreviewRef.current.style.opacity = String(0.55 + ratio * 0.45)
          chargePreviewRef.current.style.transform = `translateY(${-30 - ratio * 58}px) scale(${scale.toFixed(3)})`
        }
        if (ratio >= 1 && !maxBuzzDoneRef.current) {
          maxBuzzDoneRef.current = true
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(18)
          }
        }
      }
      holdRafRef.current = window.requestAnimationFrame(tick)
    }

    holdRafRef.current = window.requestAnimationFrame(tick)
  }

  const handlePointerRelease = (shouldEmit: boolean) => {
    const start = holdStartRef.current
    holdStartRef.current = null
    stopHoldLoop()
    setIsPressed(false)

    if (start === null || !shouldEmit) return
    const heldMs = performance.now() - start

    if (heldMs < MIN_HOLD_MS) {
      handleTap()
      return
    }

    // Release one big charged heart proportional to hold duration
    const ratio = Math.min(1, (heldMs - MIN_HOLD_MS) / (MAX_HOLD_MS - MIN_HOLD_MS))
    const chargeScale = Number((1.1 + ratio * 4.5).toFixed(2))
    spawnChargedHeart(chargeScale)

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ratio >= 0.7 ? [14, 18, 14] : 12)
    }

    const socket = getGlobalChatSocket()
    if (socket?.connected) {
      lastEmitAtRef.current = Date.now()
      socket.emit('heart:send', {
        combo: Math.max(1, combo),
        count: 1,
        chargeScale,
      })
    }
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

      {/* Emitted hearts & sparkles popping out from underneath the heart button */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-1/2 bottom-1 z-0 translate-x-1/2 overflow-visible"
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

      {/* Live charging preview heart growing smoothly while held */}
      <div
        ref={chargePreviewRef}
        aria-hidden="true"
        style={{ opacity: 0, transform: 'scale(0.4)' }}
        className="pointer-events-none absolute right-1/2 bottom-5 z-20 -mr-4 will-change-transform"
      >
        <Heart className="size-8 fill-rose-500 text-amber-200 drop-shadow-[0_0_16px_rgba(244,63,94,0.75)]" />
      </div>

      {/* Gamified squircle heart power-up button (tap for burst, hold to charge big heart) */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerUp={() => handlePointerRelease(true)}
        onPointerLeave={() => handlePointerRelease(false)}
        onPointerCancel={() => handlePointerRelease(false)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={combo > 1 ? `Send love, ${combo} combo` : 'Tap for heart or hold for a big heart'}
        className={cn(
          'relative z-10 grid size-10 touch-none place-items-center overflow-hidden rounded-[14px] text-surface transition-all duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          tier >= 4 || isCharging ? 'btn-gem-heart-fever' : 'btn-gem-heart',
          isCharging
            ? 'scale-110 ring-2 ring-amber-300/70'
            : isPressed
              ? combo % 2 === 0
                ? 'scale-115 -rotate-6'
                : 'scale-115 rotate-6'
              : isRemotePulse
                ? 'scale-108'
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
