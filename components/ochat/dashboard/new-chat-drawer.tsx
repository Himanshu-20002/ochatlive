'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, MessageCirclePlus, Search, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import {
  type ChatConversation,
  type ChatSearchUser,
  searchChatUsers,
  startConversation,
} from '@/lib/chat-client'

type NewChatDrawerProps = {
  isOpen: boolean
  onClose: () => void
  onConversationReady: (conversation: ChatConversation) => void
}

export function NewChatDrawer({ isOpen, onClose, onConversationReady }: NewChatDrawerProps) {
  const [mounted, setMounted] = useState(false)
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<ChatSearchUser[]>([])
  const [loading, setLoading] = useState(false)
  const [startingUserId, setStartingUserId] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setErrorText(null)
      try {
        const list = await searchChatUsers(query)
        if (!cancelled) setUsers(list)
      } catch (err) {
        if (!cancelled) setErrorText(err instanceof Error ? err.message : 'Could not load users')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, query.trim() ? 250 : 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, query])

  const handleStart = async (targetUserId: string) => {
    setStartingUserId(targetUserId)
    setErrorText(null)
    try {
      const conv = await startConversation(targetUserId)
      onClose()
      onConversationReady(conv)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not open chat')
    } finally {
      setStartingUserId(null)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="new-chat-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Start a new chat"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            key="new-chat-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[84dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-x border-line bg-surface shadow-lavender"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
            </div>

            <div className="shrink-0 px-4 pt-1 pb-3 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-full bg-lavender/15 text-lavender">
                    <UserPlus className="size-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-serif text-lg font-semibold leading-tight text-ink">New Chat</h2>
                    <p className="text-[11px] text-ink-soft">Find OchatLive members by name or 6-digit ID</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close new chat drawer"
                  className="grid size-8 place-items-center rounded-full border border-line text-ink-soft hover:bg-canvas hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="relative mt-3">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-soft"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name or ID (e.g. 240059)..."
                  className="w-full rounded-full border border-line bg-canvas py-2 pr-4 pl-9 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-lavender focus:outline-none"
                />
              </div>

              {errorText && (
                <p role="alert" className="mt-2.5 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {errorText}
                </p>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-5">
              {loading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-ink-soft">
                  <Loader2 className="size-5 animate-spin text-lavender" />
                  <span className="text-xs font-semibold">Finding members...</span>
                </div>
              ) : users.length === 0 ? (
                <p className="py-10 text-center text-xs font-medium text-ink-soft">
                  No members found yet. Invite friends to join OchatLive!
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {users.map((u) => {
                    const isStarting = startingUserId === u.id
                    return (
                      <li
                        key={u.id}
                        className="flex items-center gap-3 rounded-2xl border border-line bg-canvas/60 p-2.5"
                      >
                        <div className="relative size-11 shrink-0">
                          <img
                            src={resolveAvatarUrl(u.avatarUrl) || PRESET_AVATARS[0].src}
                            alt={u.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                                e.currentTarget.src = PRESET_AVATARS[0].src
                              }
                            }}
                            className="size-11 rounded-full object-cover ring-2 ring-surface"
                          />
                          {u.online && (
                            <span
                              aria-label="Online"
                              className="absolute right-0 bottom-0 size-3 rounded-full bg-emerald-400 ring-2 ring-surface"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-ink">{u.name}</p>
                          <p className="truncate text-[10px] font-medium text-ink-soft">
                            ID: {u.numericId} · {u.zone || 'Love Zone'}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={startingUserId !== null}
                          onClick={() => handleStart(u.id)}
                          className="bg-brand-primary inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition-transform active:scale-95 disabled:opacity-60"
                        >
                          {isStarting ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <>
                              <MessageCirclePlus className="size-3.5" aria-hidden="true" />
                              Chat
                            </>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
