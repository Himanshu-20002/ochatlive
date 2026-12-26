'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { type BlockedUserItem, fetchBlockedUsers } from '@/lib/moments-client'
import { useMoments } from './moments-provider'

export function BlockedUsersSheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { unblockUser } = useMoments()
  const [mounted, setMounted] = useState(false)
  const [items, setItems] = useState<BlockedUserItem[]>([])
  const [loading, setLoading] = useState(false)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setLoading(true)
    void fetchBlockedUsers({ signal: controller.signal })
      .then((list) => setItems(list))
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [open])

  const handleUnblock = async (userId: string) => {
    if (unblockingId) return
    setUnblockingId(userId)
    try {
      await unblockUser(userId)
      setItems((prev) => prev.filter((u) => u.id !== userId))
    } finally {
      setUnblockingId(null)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="blocked-users-title"
          className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center"
        >
          <motion.button
            type="button"
            aria-label="Close blocked users"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-night-deep/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-line bg-surface shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-plum-text" aria-hidden="true" />
                <h2 id="blocked-users-title" className="text-sm font-extrabold text-ink">
                  Blocked Users
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-bold text-ink">No blocked users</p>
                  <p className="mt-1 text-xs text-ink-soft">
                    Users you block from Moments will appear here.
                  </p>
                </div>
              ) : (
                items.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={u.avatarUrl || PRESET_AVATARS[0].src}
                        alt={u.name}
                        className="size-9 shrink-0 rounded-full border border-line object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">{u.name}</p>
                        <p className="text-[10px] text-ink-soft">ID: {u.numericId}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={unblockingId === u.id}
                      onClick={() => void handleUnblock(u.id)}
                      className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-plum-text hover:bg-lavender-light/20 disabled:opacity-50"
                    >
                      {unblockingId === u.id ? 'Unblocking...' : 'Unblock'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
