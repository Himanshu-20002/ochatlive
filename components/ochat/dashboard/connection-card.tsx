'use client'

import type { ConnectionKind, UserConnectionItem } from '@/lib/users-client'
import { cn } from '@/lib/utils'

type ConnectionCardProps = {
  connection: UserConnectionItem
  currentUserId?: string
  onOpenProfile: (userId: string, seed: { name: string; avatarUrl: string; zone: string }) => void
}

type BondVisual = {
  label: string
  topTag: string
  cardBg: string
  border: string
  pillBg: string
  topPillBg: string
  orbBg: string
}

function getBondVisual(kind: ConnectionKind): BondVisual {
  if (kind === 'LOVER') {
    return {
      label: 'Lover',
      topTag: 'Soul Bond',
      cardBg: 'from-[#FFF8F6] via-[#FFF3F3] to-[#FFEAF0]',
      border: 'border-rose-200/80',
      pillBg: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white',
      topPillBg: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white',
      orbBg: 'bg-rose-200/45',
    }
  }
  if (kind === 'BRO' || kind === 'BRO_SIS') {
    return {
      label: 'Bro',
      topTag: 'Day One',
      cardBg: 'from-[#F6FAFF] via-[#EFF6FF] to-[#E6F2FF]',
      border: 'border-sky-200/85',
      pillBg: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white',
      topPillBg: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white',
      orbBg: 'bg-sky-200/45',
    }
  }
  if (kind === 'SIS') {
    return {
      label: 'Sis',
      topTag: 'Bestie',
      cardBg: 'from-[#FFF9F4] via-[#FFF3EC] to-[#FFEAE3]',
      border: 'border-orange-200/80',
      pillBg: 'bg-gradient-to-r from-orange-400 to-rose-400 text-white',
      topPillBg: 'bg-gradient-to-r from-orange-400 to-rose-400 text-white',
      orbBg: 'bg-orange-200/40',
    }
  }
  return {
    label: 'Friend',
    topTag: 'Close Bond',
    cardBg: 'from-[#FFFDF4] via-[#FFF7E6] to-[#FFEFD6]',
    border: 'border-amber-200/85',
    pillBg: 'bg-gradient-to-r from-amber-400 to-orange-400 text-white',
    topPillBg: 'bg-gradient-to-r from-amber-500 to-orange-400 text-white',
    orbBg: 'bg-amber-200/45',
  }
}

/**
 * Lightweight bespoke SVG emblem unique to each OchatLive bond type.
 */
function BondCrestSvg({ kind }: { kind: ConnectionKind }) {
  if (kind === 'LOVER') {
    return (
      <svg viewBox="0 0 64 64" className="size-16 drop-shadow-[0_8px_14px_rgba(244,63,94,0.28)]" aria-hidden="true">
        <defs>
          <linearGradient id="lover-gem" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF8FA3" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
          <linearGradient id="lover-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="34" r="22" fill="url(#lover-gold)" opacity="0.22" />
        <path
          d="M22 15l4 5 6-7 6 7 4-5 2 8H20l2-8z"
          fill="url(#lover-gold)"
          stroke="#B45309"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M32 54C32 54 12 41.5 12 28.5C12 22.7 16.5 18.5 22 18.5C25.8 18.5 29.4 20.6 32 23.8C34.6 20.6 38.2 18.5 42 18.5C47.5 18.5 52 22.7 52 28.5C52 41.5 32 54 32 54Z"
          fill="url(#lover-gem)"
          stroke="#FFF1F2"
          strokeWidth="1.8"
        />
        <path d="M21 25.5c2-2.5 5.5-2.5 7.5-.5" stroke="#FFE4E6" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <circle cx="48" cy="18" r="2" fill="#F59E0B" />
        <circle cx="15" cy="19" r="1.5" fill="#FB7185" />
      </svg>
    )
  }

  if (kind === 'BRO' || kind === 'BRO_SIS') {
    return (
      <svg viewBox="0 0 64 64" className="size-16 drop-shadow-[0_8px_14px_rgba(14,165,233,0.26)]" aria-hidden="true">
        <defs>
          <linearGradient id="bro-shield" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="bro-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="33" r="22" fill="#BAE6FD" opacity="0.35" />
        <path
          d="M32 10L50 17V32C50 43.5 42.2 51.5 32 55C21.8 51.5 14 43.5 14 32V17L32 10Z"
          fill="url(#bro-shield)"
          stroke="url(#bro-gold)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M32 20L35.2 27.6L43.4 28.3L37.1 33.7L39 41.8L32 37.5L25 41.8L26.9 33.7L20.6 28.3L28.8 27.6L32 20Z"
          fill="url(#bro-gold)"
        />
      </svg>
    )
  }

  if (kind === 'SIS') {
    return (
      <svg viewBox="0 0 64 64" className="size-16 drop-shadow-[0_8px_14px_rgba(251,146,60,0.26)]" aria-hidden="true">
        <defs>
          <linearGradient id="sis-petal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="55%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#F43F5E" />
          </linearGradient>
          <linearGradient id="sis-core" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="22" fill="#FED7AA" opacity="0.32" />
        <g fill="url(#sis-petal)" stroke="#FFF7ED" strokeWidth="1.4">
          <ellipse cx="32" cy="18" rx="7.5" ry="10" />
          <ellipse cx="32" cy="46" rx="7.5" ry="10" />
          <ellipse cx="18" cy="32" rx="10" ry="7.5" />
          <ellipse cx="46" cy="32" rx="10" ry="7.5" />
        </g>
        <circle cx="32" cy="32" r="8.5" fill="url(#sis-core)" stroke="#FFFBEB" strokeWidth="2" />
        <circle cx="29.5" cy="29.5" r="2.2" fill="#FFFFFF" opacity="0.85" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 64 64" className="size-16 drop-shadow-[0_8px_14px_rgba(245,158,11,0.28)]" aria-hidden="true">
      <defs>
        <linearGradient id="friend-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="friend-core" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="22" fill="#FDE68A" opacity="0.35" />
      <circle cx="32" cy="32" r="19" fill="url(#friend-gold)" stroke="#FFFBEB" strokeWidth="2" />
      <path
        d="M32 17L35.9 26.2L45.8 27.1L38.3 33.6L40.5 43.4L32 38.2L23.5 43.4L25.7 33.6L18.2 27.1L28.1 26.2L32 17Z"
        fill="url(#friend-core)"
      />
      <circle cx="49" cy="16" r="2" fill="#F59E0B" />
      <circle cx="15" cy="48" r="1.6" fill="#FB923C" />
    </svg>
  )
}

export function ConnectionCard({ connection, currentUserId, onOpenProfile }: ConnectionCardProps) {
  const visual = getBondVisual(connection.kind)
  const attribution =
    connection.sender.id === currentUserId
      ? `You → ${connection.receiver.name}`
      : `From ${connection.sender.name}`

  return (
    <button
      type="button"
      onClick={() =>
        onOpenProfile(connection.peer.id, {
          name: connection.peer.name,
          avatarUrl: connection.peer.avatarUrl,
          zone: connection.peer.zone,
        })
      }
      className={cn(
        'group relative flex aspect-[3/3] min-h-[205px] w-[170px] max-w-[200px] flex-col justify-between overflow-hidden rounded-[22px] border bg-gradient-to-b p-3.5 text-left shadow-[0_6px_18px_rgba(217,119,6,0.08)] transition-transform active:scale-[0.97]',
        visual.cardBg,
        visual.border,
      )}
    >
      {/* Soft warm ambient background glow */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-5 -bottom-5 size-28 rounded-full blur-xl',
          visual.orbBg,
        )}
      />

      {/* Top-left bond status pill */}
      <div className="relative flex items-center justify-between">
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[9.5px] font-extrabold tracking-wide shadow-xs',
            visual.topPillBg,
          )}
        >
          {visual.topTag}
        </span>
      </div>

      {/* Centerpiece bespoke emblem */}
      <div className="relative flex flex-1 items-center justify-center py-2">
        <BondCrestSvg kind={connection.kind} />
      </div>

      {/* Bottom identity block: Avatar + Name + Bond Pill + Attribution */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <span className="size-10 shrink-0 overflow-hidden rounded-full bg-white ring-2 ring-white shadow-sm">
            <img
              src={connection.peer.avatarUrl}
              alt={connection.peer.name}
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-extrabold leading-tight text-slate-900">
              {connection.peer.name}
            </p>
            <span
              className={cn(
                'mt-1 inline-flex items-center rounded-full px-2 py-[2px] text-[9.5px] font-extrabold leading-none shadow-2xs',
                visual.pillBg,
              )}
            >
              {visual.label}
            </span>
          </div>
        </div>

        {/* Subtle sender → receiver attribution */}
        <p className="mt-1.5 truncate text-[9.5px] font-medium text-slate-500">
          {attribution}
        </p>
      </div>
    </button>
  )
}
