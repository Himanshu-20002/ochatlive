'use client'

import { motion } from 'framer-motion'
import type { CSSProperties } from 'react'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import type { SuperChatEffect } from '@/lib/home-client'
import { cn } from '@/lib/utils'

export type SuperChatEffectMeta = {
  id: SuperChatEffect
  label: string
  from: string
  to: string
  pickerActiveClass: string
  dockGlowClass: string
  pillSurfaceClass: string
}

export const SUPER_CHAT_EFFECTS: SuperChatEffectMeta[] = [
  {
    id: 'fire',
    label: 'Fire',
    from: '#F97316',
    to: '#DC2626',
    pickerActiveClass:
      'border-orange-400 bg-gradient-to-b from-orange-950/90 via-red-950/85 to-amber-950/90 text-amber-100 shadow-[0_6px_18px_rgba(234,88,12,0.34)]',
    dockGlowClass: 'shadow-[0_0_16px_rgba(249,115,22,0.72)]',
    pillSurfaceClass:
      'bg-gradient-to-r from-[#2c0d07]/82 via-[#6c1d0c]/75 to-[#9a3412]/68 text-amber-50 ring-1 ring-orange-400/65 shadow-[0_6px_18px_rgba(234,88,12,0.28)]',
  },
  {
    id: 'love',
    label: 'Love',
    from: '#F43F5E',
    to: '#EC4899',
    pickerActiveClass:
      'border-rose-400 bg-gradient-to-b from-rose-950/90 via-pink-950/85 to-fuchsia-950/90 text-rose-100 shadow-[0_6px_18px_rgba(244,63,94,0.34)]',
    dockGlowClass: 'shadow-[0_0_16px_rgba(244,63,94,0.72)]',
    pillSurfaceClass:
      'bg-gradient-to-r from-[#360b22]/82 via-[#7a1648]/74 to-[#be185d]/66 text-rose-50 ring-1 ring-rose-300/65 shadow-[0_6px_18px_rgba(244,63,94,0.28)]',
  },
  {
    id: 'royal',
    label: 'Royal',
    from: '#FBBF24',
    to: '#9333EA',
    pickerActiveClass:
      'border-amber-400 bg-gradient-to-b from-[#2a1242]/95 via-[#3d1760]/90 to-[#4a2610]/90 text-amber-100 shadow-[0_6px_18px_rgba(245,158,11,0.34)]',
    dockGlowClass: 'shadow-[0_0_16px_rgba(251,191,36,0.72)]',
    pillSurfaceClass:
      'bg-gradient-to-r from-[#24103a]/85 via-[#4c1d73]/76 to-[#78350f]/68 text-amber-50 ring-1 ring-amber-300/65 shadow-[0_6px_18px_rgba(245,158,11,0.28)]',
  },
  {
    id: 'spark',
    label: 'Electric',
    from: '#22D3EE',
    to: '#7C3AED',
    pickerActiveClass:
      'border-cyan-400 bg-gradient-to-b from-[#071c2c]/95 via-[#0f2447]/90 to-[#25134e]/90 text-cyan-100 shadow-[0_6px_18px_rgba(34,211,238,0.32)]',
    dockGlowClass: 'shadow-[0_0_16px_rgba(34,211,238,0.72)]',
    pillSurfaceClass:
      'bg-gradient-to-r from-[#071e30]/85 via-[#13315c]/76 to-[#3b1c71]/70 text-cyan-50 ring-1 ring-cyan-300/65 shadow-[0_6px_18px_rgba(34,211,238,0.28)]',
  },
]

export function getSuperChatEffectMeta(effect?: SuperChatEffect): SuperChatEffectMeta {
  return SUPER_CHAT_EFFECTS.find((e) => e.id === effect) ?? SUPER_CHAT_EFFECTS[0]
}

/**
 * Crisp layered inline SVG vector emblem (zero raw Unicode emojis).
 */
export function SuperChatEffectGlyph({
  effect,
  className,
}: {
  effect?: SuperChatEffect
  className?: string
}) {
  if (effect === 'love') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('size-4 shrink-0', className)}>
        <defs>
          <linearGradient id="sc-love-g" x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
        </defs>
        <path
          fill="url(#sc-love-g)"
          d="M12 20.6c-.35 0-.7-.12-.98-.35C6.1 16.25 3 13.06 3 9.15 3 6.26 5.26 4 8.08 4c1.61 0 3.14.78 3.92 2.02C12.78 4.78 14.31 4 15.92 4 18.74 4 21 6.26 21 9.15c0 3.91-3.1 7.1-8.02 11.1-.28.23-.63.35-.98.35z"
        />
        <path
          fill="#FFF1F2"
          fillOpacity="0.65"
          d="M7.6 6.4c-1.15.22-2.05 1.18-2.16 2.35-.04.42.47.62.74.3.62-.73 1.44-1.35 2.27-1.66.4-.15.25-.78-.17-.92-.22-.07-.45-.11-.68-.07z"
        />
      </svg>
    )
  }

  if (effect === 'royal') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('size-4 shrink-0', className)}>
        <defs>
          <linearGradient id="sc-royal-g" x1="3" y1="5" x2="21" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="52%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <path
          fill="url(#sc-royal-g)"
          d="M3.5 17.5 2.2 8.2c-.12-.84.88-1.34 1.52-.77l4.18 3.72 3.32-5.48a.92.92 0 0 1 1.56 0l3.32 5.48 4.18-3.72c.64-.57 1.64-.07 1.52.77l-1.3 9.3a1.6 1.6 0 0 1-1.58 1.38H5.08a1.6 1.6 0 0 1-1.58-1.38z"
        />
        <circle cx="12" cy="14.2" r="1.4" fill="#FFFBEB" />
      </svg>
    )
  }

  if (effect === 'spark') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('size-4 shrink-0', className)}>
        <defs>
          <linearGradient id="sc-spark-g" x1="5" y1="2" x2="19" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <path
          fill="url(#sc-spark-g)"
          d="M13.6 2.3 5.2 12.6c-.45.55-.06 1.38.65 1.38H11l-1.1 7.2c-.12.78.88 1.24 1.38.63l8.5-10.3c.45-.55.06-1.38-.65-1.38h-5.15l1.02-7.2c.11-.78-.89-1.24-1.4-.63z"
        />
      </svg>
    )
  }

  // Default: Real multi-layered flickering Fire flame SVG
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('size-4 shrink-0', className)}>
      <defs>
        <linearGradient id="sc-fire-outer" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
        <linearGradient id="sc-fire-inner" x1="12" y1="10" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        fill="url(#sc-fire-outer)"
        d="M12.6 2.2c.25 3.1-1.9 4.9-3.1 6.6-1.4 2-2.2 3.8-2.2 5.9 0 3.7 2.8 6.8 6.5 6.8 3.6 0 6.2-2.8 6.2-6.4 0-3.1-1.7-5.6-3.7-7.4-.15 1.3-.9 2.2-1.8 2.6.6-2.4-.1-5.8-1.9-8.1z"
      />
      <path
        fill="url(#sc-fire-inner)"
        d="M13.2 11.4c-.3 1.4-1.3 2.2-1.9 3.2-.5.8-.7 1.6-.7 2.4 0 1.6 1.2 2.9 2.8 2.9 1.6 0 2.8-1.3 2.8-2.9 0-1.5-.9-2.8-2-3.8-.1.6-.4 1-.9 1.2.2-1 .1-2.1-.1-3z"
      />
    </svg>
  )
}

/**
 * Real animated live preview inside each of the 4 Super Chat effect picker cards.
 */
export function SuperChatEffectPreview({
  effect,
  active,
}: {
  effect: SuperChatEffect
  active: boolean
}) {
  return (
    <span className="relative flex size-9 items-center justify-center overflow-visible">
      {effect === 'fire' && (
        <>
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 rounded-full bg-radial from-orange-400/55 via-red-500/25 to-transparent blur-[4px]',
              active ? 'opacity-100' : 'opacity-65',
            )}
          />
          <span
            aria-hidden="true"
            style={{ '--ember-x': '-4px', '--ember-dur': '1.3s', '--ember-delay': '0s' } as CSSProperties}
            className="animate-fx-ember pointer-events-none absolute bottom-2 left-2 size-1 rounded-full bg-amber-300"
          />
          <span
            aria-hidden="true"
            style={{ '--ember-x': '5px', '--ember-dur': '1.6s', '--ember-delay': '0.5s' } as CSSProperties}
            className="animate-fx-ember pointer-events-none absolute right-2 bottom-2.5 size-1 rounded-full bg-orange-400"
          />
          <SuperChatEffectGlyph effect="fire" className="animate-fx-flame relative z-10 size-6 drop-shadow-[0_0_6px_rgba(249,115,22,0.75)]" />
        </>
      )}

      {effect === 'love' && (
        <>
          <span
            aria-hidden="true"
            className="animate-fx-rose-pulse pointer-events-none absolute inset-1 rounded-full border border-rose-400/75"
          />
          <span
            aria-hidden="true"
            style={{ '--ember-x': '-3px', '--ember-dur': '1.8s', '--ember-delay': '0.2s' } as CSSProperties}
            className="animate-fx-ember pointer-events-none absolute bottom-2 left-1.5 size-1.5 rounded-full bg-pink-300/85"
          />
          <SuperChatEffectGlyph effect="love" className="relative z-10 size-5.5 drop-shadow-[0_0_6px_rgba(244,63,94,0.7)]" />
        </>
      )}

      {effect === 'royal' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0.5 animate-[spin_6s_linear_infinite] rounded-full bg-[conic-gradient(from_0deg,rgba(251,191,36,0.55),transparent_40%,rgba(192,132,252,0.55),transparent_80%)] blur-[1px]"
          />
          <span
            aria-hidden="true"
            style={{ '--glint-dur': '1.7s', '--glint-delay': '0s' } as CSSProperties}
            className="animate-fx-glint pointer-events-none absolute top-0.5 right-0.5 size-1.5 rounded-full bg-amber-200"
          />
          <SuperChatEffectGlyph effect="royal" className="relative z-10 size-5.5 drop-shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
        </>
      )}

      {effect === 'spark' && (
        <>
          <span
            aria-hidden="true"
            className="animate-fx-electric pointer-events-none absolute inset-0.5 rounded-full border border-cyan-300/80 shadow-[0_0_10px_rgba(34,211,238,0.65)]"
          />
          <SuperChatEffectGlyph effect="spark" className="animate-fx-electric relative z-10 size-5.5 drop-shadow-[0_0_6px_rgba(34,211,238,0.85)]" />
        </>
      )}
    </span>
  )
}

/**
 * Real animated aura & rising micro-particles around active pinned avatars in the top dock.
 */
export function SuperChatDockAura({ effect }: { effect?: SuperChatEffect }) {
  const kind = effect ?? 'fire'

  if (kind === 'fire') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 overflow-visible">
        <span className="animate-fx-flame absolute inset-1 rounded-full bg-radial from-orange-500/45 via-red-600/20 to-transparent blur-[4px]" />
        <span
          style={{ '--ember-x': '-5px', '--ember-dur': '1.25s', '--ember-delay': '0s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-3 left-2 size-1 rounded-full bg-yellow-300"
        />
        <span
          style={{ '--ember-x': '4px', '--ember-dur': '1.55s', '--ember-delay': '0.45s' } as CSSProperties}
          className="animate-fx-ember absolute right-2 bottom-2.5 size-1 rounded-full bg-orange-400"
        />
        <span
          style={{ '--ember-x': '1px', '--ember-dur': '1.4s', '--ember-delay': '0.9s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-3.5 left-1/2 size-1 rounded-full bg-amber-200"
        />
        <SuperChatEffectGlyph
          effect="fire"
          className="animate-fx-flame absolute -top-0.5 -right-0.5 size-4 drop-shadow-[0_0_5px_rgba(249,115,22,0.9)]"
        />
      </span>
    )
  }

  if (kind === 'love') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 overflow-visible">
        <span className="animate-fx-rose-pulse absolute inset-1 rounded-full border-2 border-rose-400/75" />
        <span
          style={{ '--ember-x': '-4px', '--ember-dur': '1.7s', '--ember-delay': '0.2s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-3 left-2 size-1.5 rounded-full bg-rose-300/90"
        />
        <span
          style={{ '--ember-x': '5px', '--ember-dur': '2s', '--ember-delay': '0.8s' } as CSSProperties}
          className="animate-fx-ember absolute right-2 bottom-3 size-1 rounded-full bg-pink-200"
        />
        <SuperChatEffectGlyph
          effect="love"
          className="absolute -top-0.5 -right-0.5 size-3.5 drop-shadow-[0_0_5px_rgba(244,63,94,0.85)]"
        />
      </span>
    )
  }

  if (kind === 'royal') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 overflow-visible">
        <span
          style={{ '--glint-dur': '1.6s', '--glint-delay': '0s' } as CSSProperties}
          className="animate-fx-glint absolute top-1 left-1 size-1.5 rounded-full bg-amber-200 shadow-[0_0_6px_#fde047]"
        />
        <span
          style={{ '--glint-dur': '2.1s', '--glint-delay': '0.7s' } as CSSProperties}
          className="animate-fx-glint absolute right-1 bottom-2 size-1 rounded-full bg-yellow-100 shadow-[0_0_6px_#fde047]"
        />
        <SuperChatEffectGlyph
          effect="royal"
          className="absolute -top-1 -right-0.5 size-4 drop-shadow-[0_0_5px_rgba(251,191,36,0.9)]"
        />
      </span>
    )
  }

  // spark / electric
  return (
    <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 overflow-visible">
      <span className="animate-fx-electric absolute inset-1 rounded-full border border-cyan-300/85 shadow-[0_0_10px_rgba(34,211,238,0.75)]" />
      <SuperChatEffectGlyph
        effect="spark"
        className="animate-fx-electric absolute -top-0.5 -right-0.5 size-4 drop-shadow-[0_0_6px_rgba(34,211,238,0.95)]"
      />
    </span>
  )
}

/**
 * Lightweight animated backdrop layer rendered inside Global Chat & Spotlight Super Chat pills.
 */
export function SuperChatPillBackdrop({ effect }: { effect?: SuperChatEffect }) {
  const kind = effect ?? 'fire'

  if (kind === 'fire') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span className="animate-fx-flame absolute -bottom-3 inset-x-2 h-6 rounded-full bg-gradient-to-t from-orange-500/45 via-amber-400/20 to-transparent blur-sm" />
        <span
          style={{ '--ember-x': '6px', '--ember-dur': '1.6s', '--ember-delay': '0s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-0.5 left-[18%] size-1 rounded-full bg-amber-300"
        />
        <span
          style={{ '--ember-x': '-5px', '--ember-dur': '1.9s', '--ember-delay': '0.6s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-0.5 left-[54%] size-1 rounded-full bg-orange-400"
        />
        <span
          style={{ '--ember-x': '4px', '--ember-dur': '1.5s', '--ember-delay': '1.1s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-0.5 left-[82%] size-1 rounded-full bg-yellow-200"
        />
      </span>
    )
  }

  if (kind === 'love') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span className="animate-fx-gold-sheen absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-rose-200/30 to-transparent" />
        <span
          style={{ '--ember-x': '4px', '--ember-dur': '2.1s', '--ember-delay': '0.1s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-0.5 left-[24%] size-1.5 rounded-full bg-rose-300/80"
        />
        <span
          style={{ '--ember-x': '-4px', '--ember-dur': '2.3s', '--ember-delay': '0.9s' } as CSSProperties}
          className="animate-fx-ember absolute bottom-0.5 left-[72%] size-1 rounded-full bg-pink-200/85"
        />
      </span>
    )
  }

  if (kind === 'royal') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span className="animate-fx-gold-sheen absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/35 to-transparent" />
        <span
          style={{ '--glint-dur': '1.8s', '--glint-delay': '0.2s' } as CSSProperties}
          className="animate-fx-glint absolute top-1.5 right-3 size-1.5 rounded-full bg-amber-200"
        />
      </span>
    )
  }

  // spark / electric
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <span className="animate-fx-gold-sheen absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-cyan-200/40 to-transparent" />
      <span className="animate-fx-electric absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-cyan-300/45" />
    </span>
  )
}

const FRAME_THEME_TOKENS: Record<
  SuperChatEffect,
  {
    conic: string
    innerBg: string
    badgeBg: string
    avatarRing: string
    cornerStroke: string
    outerGlow: string
  }
> = {
  fire: {
    conic: 'conic-gradient(from 0deg, transparent 0deg, #FDE047 55deg, #F97316 115deg, #DC2626 175deg, transparent 240deg, #F59E0B 315deg, transparent 360deg)',
    innerBg: 'bg-gradient-to-br from-[#230905]/94 via-[#451108]/92 to-[#1f0806]/95',
    badgeBg: 'bg-gradient-to-r from-amber-400/25 to-orange-500/30 text-amber-200 ring-1 ring-amber-300/40',
    avatarRing: 'ring-2 ring-amber-300/90 shadow-[0_0_12px_rgba(249,115,22,0.75)]',
    cornerStroke: '#FDBA74',
    outerGlow: 'shadow-[0_10px_28px_rgba(234,88,12,0.34)]',
  },
  love: {
    conic: 'conic-gradient(from 0deg, transparent 0deg, #FDA4AF 55deg, #F43F5E 120deg, #EC4899 180deg, transparent 245deg, #F472B6 315deg, transparent 360deg)',
    innerBg: 'bg-gradient-to-br from-[#2b081b]/94 via-[#521034]/92 to-[#220718]/95',
    badgeBg: 'bg-gradient-to-r from-rose-400/25 to-pink-500/30 text-rose-200 ring-1 ring-rose-300/45',
    avatarRing: 'ring-2 ring-rose-300/90 shadow-[0_0_12px_rgba(244,63,94,0.75)]',
    cornerStroke: '#FDA4AF',
    outerGlow: 'shadow-[0_10px_28px_rgba(244,63,94,0.34)]',
  },
  royal: {
    conic: 'conic-gradient(from 0deg, transparent 0deg, #FEF08A 55deg, #F59E0B 115deg, #A855F7 180deg, transparent 245deg, #FBBF24 315deg, transparent 360deg)',
    innerBg: 'bg-gradient-to-br from-[#1d0b30]/95 via-[#381458]/92 to-[#2b1509]/95',
    badgeBg: 'bg-gradient-to-r from-amber-300/25 to-purple-400/30 text-amber-200 ring-1 ring-amber-300/45',
    avatarRing: 'ring-2 ring-amber-300/95 shadow-[0_0_12px_rgba(251,191,36,0.78)]',
    cornerStroke: '#FDE047',
    outerGlow: 'shadow-[0_10px_28px_rgba(245,158,11,0.32)]',
  },
  spark: {
    conic: 'conic-gradient(from 0deg, transparent 0deg, #A5F3FC 50deg, #22D3EE 115deg, #8B5CF6 180deg, transparent 245deg, #38BDF8 315deg, transparent 360deg)',
    innerBg: 'bg-gradient-to-br from-[#061524]/95 via-[#0e2647]/92 to-[#1f1042]/95',
    badgeBg: 'bg-gradient-to-r from-cyan-400/25 to-violet-500/30 text-cyan-200 ring-1 ring-cyan-300/45',
    avatarRing: 'ring-2 ring-cyan-300/95 shadow-[0_0_12px_rgba(34,211,238,0.78)]',
    cornerStroke: '#67E8F9',
    outerGlow: 'shadow-[0_10px_28px_rgba(34,211,238,0.32)]',
  },
}

/**
 * Bespoke animated-reveal designer Super Chat frame with asymmetric sculpted silhouette,
 * rotating 1.5px glowing conic energy border, left-to-right light flash reveal, and SVG corner accents.
 */
export function SuperChatDesignerFrame({
  author,
  avatar,
  text,
  effect = 'fire',
  onClick,
}: {
  author: string
  avatar: string
  text: string
  effect?: SuperChatEffect
  onClick?: () => void
}) {
  const tokens = FRAME_THEME_TOKENS[effect] ?? FRAME_THEME_TOKENS.fire

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, x: -44, scale: 0.94 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -20, scale: 0.96 }}
      transition={{
        type: 'spring',
        stiffness: 340,
        damping: 26,
        mass: 0.78,
      }}
      onClick={onClick}
      className={cn(
        'will-change-transform group relative w-fit max-w-full shrink-0 cursor-pointer overflow-hidden rounded-tl-[6px] rounded-tr-[20px] rounded-br-[6px] rounded-bl-[20px] p-[1.5px] text-left transition-transform active:scale-[0.98]',
        tokens.outerGlow,
      )}
    >
      {/* Rotating GPU-composited luminous energy border */}
      <span
        aria-hidden="true"
        style={{ background: tokens.conic }}
        className="animate-fx-border-orbit pointer-events-none absolute -inset-[120%] will-change-transform"
      />

      {/* Deep obsidian-velvet inner core */}
      <div
        className={cn(
          'relative flex items-center gap-2.5 overflow-hidden rounded-tl-[5px] rounded-tr-[18.5px] rounded-br-[5px] rounded-bl-[18.5px] px-3 py-2 backdrop-blur-xl',
          tokens.innerBg,
        )}
      >
        {/* Top specular glass highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />

        {/* One-shot left-to-right unveil light flash */}
        <span
          aria-hidden="true"
          className="animate-fx-reveal-flash pointer-events-none absolute inset-y-0 left-0 z-20 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent will-change-transform"
        />

        {/* Theme ambient particles & glow backdrop */}
        <SuperChatPillBackdrop effect={effect} />

        {/* Bespoke SVG corner filigree accents (top-left & bottom-right) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 18 18"
          fill="none"
          className="pointer-events-none absolute top-0.5 left-0.5 size-3 opacity-80"
        >
          <path d="M1.5 11V2.5C1.5 2 2 1.5 2.5 1.5H11" stroke={tokens.cornerStroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 18 18"
          fill="none"
          className="pointer-events-none absolute right-0.5 bottom-0.5 size-3 opacity-80"
        >
          <path d="M16.5 7v8.5c0 .5-.5 1-1 1H7" stroke={tokens.cornerStroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>

        {/* Prestige Ringed Avatar with micro-spring pop */}
        <motion.span
          initial={{ scale: 0.72, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.08 }}
          className={cn(
            'relative z-10 size-7 shrink-0 overflow-hidden rounded-full',
            tokens.avatarRing,
          )}
        >
          <img
            src={avatar || PRESET_AVATARS[0].src}
            alt=""
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                e.currentTarget.src = PRESET_AVATARS[0].src
              }
            }}
            className="size-full object-cover"
          />
        </motion.span>

        {/* Prestige 2-row Typography: Emblem + Name + SUPER tag, then Message */}
        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <SuperChatEffectGlyph effect={effect} className="size-3.5 shrink-0" />
            <span className="truncate text-[11px] font-extrabold tracking-tight text-white">
              {author}
            </span>
            <span
              className={cn(
                'shrink-0 rounded-full px-1.5 py-[1px] text-[8px] font-black tracking-wider uppercase',
                tokens.badgeBg,
              )}
            >
              SUPER
            </span>
          </div>
          <p className="mt-0.5 break-words text-[11.5px] leading-snug font-medium text-white/92">
            {text}
          </p>
        </div>
      </div>
    </motion.button>
  )
}
