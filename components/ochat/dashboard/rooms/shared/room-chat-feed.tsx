'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { memo, useEffect, useMemo, useRef, type RefObject } from 'react'

import { cn } from '@/lib/utils'

export const ROOM_CHAT_TTL_MS = 30_000

export type RoomChatFeedItem = {
  id: string
  sender: string
  text: string
  badge?: string
  gender?: 'boy' | 'girl'
  isSystem?: boolean
  createdAt?: string
}

type RoomChatFeedProps = {
  messages: RoomChatFeedItem[]
  onPruneExpired: (expiredIds: string[]) => void
  listRef: RefObject<HTMLUListElement | null>
  variant?: 'official' | 'party'
  className?: string
}

/**
 * Ephemeral 30-second room chat feed with a pure-CSS GPU countdown fuse
 * and transform/opacity-only exit (no layout thrash or blur passes).
 */
export const RoomChatFeed = memo(function RoomChatFeed({
  messages,
  onPruneExpired,
  listRef,
  variant = 'official',
  className,
}: RoomChatFeedProps) {
  const expiryMapRef = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    const now = Date.now()
    const activeIds = new Set<string>()
    for (const msg of messages) {
      activeIds.add(msg.id)
      if (!expiryMapRef.current.has(msg.id)) {
        const parsed = msg.createdAt ? Date.parse(msg.createdAt) : Number.NaN
        const baseMs = Number.isNaN(parsed) ? now : parsed
        expiryMapRef.current.set(msg.id, baseMs + ROOM_CHAT_TTL_MS)
      }
    }
    for (const id of expiryMapRef.current.keys()) {
      if (!activeIds.has(id)) {
        expiryMapRef.current.delete(id)
      }
    }
  }, [messages])

  useEffect(() => {
    if (messages.length === 0) return

    const checkExpiry = () => {
      const now = Date.now()
      const expired: string[] = []
      for (const msg of messages) {
        const exp = expiryMapRef.current.get(msg.id)
        if (exp !== undefined && now >= exp) {
          expired.push(msg.id)
        }
      }
      if (expired.length > 0) {
        onPruneExpired(expired)
      }
    }

    checkExpiry()
    const timer = window.setInterval(checkExpiry, 500)
    return () => window.clearInterval(timer)
  }, [messages, onPruneExpired])

  return (
    <ul
      ref={listRef}
      aria-label="Live room chat"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain touch-pan-y pr-1 [mask-image:linear-gradient(to_bottom,transparent_0%,black_14%,black_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {messages.map((msg) => (
          <RoomChatMessageRow
            key={msg.id}
            msg={msg}
            expiresAt={expiryMapRef.current.get(msg.id)}
            variant={variant}
          />
        ))}
      </AnimatePresence>
    </ul>
  )
})

type RoomChatMessageRowProps = {
  msg: RoomChatFeedItem
  expiresAt?: number
  variant: 'official' | 'party'
}

const RoomChatMessageRow = memo(function RoomChatMessageRow({
  msg,
  expiresAt,
  variant,
}: RoomChatMessageRowProps) {
  // Compute fuse duration once per message so incoming messages never restart existing fuse bars
  const remainingSec = useMemo(() => {
    const target = expiresAt ?? Date.now() + ROOM_CHAT_TTL_MS
    return Math.max(0.2, (target - Date.now()) / 1000)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg.id])

  return (
    <motion.li
      initial={{ opacity: 0, x: -16, scale: 0.94 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{
        opacity: 0,
        y: -12,
        x: 16,
        scale: 0.88,
        transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
      }}
      transition={{ type: 'spring', damping: 24, stiffness: 340 }}
      className={cn(
        'relative w-fit shrink-0 overflow-hidden leading-snug will-change-transform',
        variant === 'official'
          ? 'max-w-[92%] rounded-2xl px-3 py-1.5 text-xs'
          : 'max-w-[88%] rounded-xl px-2.5 py-1.5 text-[11px]',
        msg.isSystem
          ? 'border border-amber-300/35 bg-amber-950/88 font-semibold text-amber-100'
          : variant === 'official'
            ? 'border border-white/15 bg-[#160c2b]/92 text-white/95 shadow-xs'
            : 'border border-white/15 bg-night-deep/92 text-surface/95 shadow-xs',
      )}
    >
      {!msg.isSystem && (
        <span
          className={cn(
            'mr-1.5 inline-flex items-center gap-1 font-extrabold',
            variant === 'official'
              ? 'text-amber-300'
              : msg.gender === 'girl'
                ? 'text-pink-300'
                : 'text-lavender-light',
          )}
        >
          {msg.badge && (
            <span className="rounded bg-amber-400/20 px-1 py-[1px] text-[9px] font-black text-amber-200">
              {msg.badge}
            </span>
          )}
          {msg.sender}:
        </span>
      )}
      <span>{msg.text}</span>

      {/* 30s GPU-composited fuse bar (zero JS animation overhead) */}
      <span
        aria-hidden="true"
        style={{ animation: `ochat-fuse ${remainingSec}s linear forwards` }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-fuchsia-400 via-amber-300 to-violet-400 opacity-80 will-change-transform"
      />
    </motion.li>
  )
})
