'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  removeConnection,
  reorderConnections,
  type ConnectionKind,
  type UserConnectionItem,
} from '@/lib/users-client'
import { cn } from '@/lib/utils'

type ManageConnectionsDrawerProps = {
  open: boolean
  connections: UserConnectionItem[]
  onClose: () => void
  onConnectionsChange: (next: UserConnectionItem[]) => void
}

function getRoleMeta(kind: ConnectionKind): { label: string; badgeClass: string } {
  if (kind === 'LOVER') {
    return { label: 'Lover', badgeClass: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white' }
  }
  if (kind === 'BRO' || kind === 'BRO_SIS') {
    return { label: 'Bro', badgeClass: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' }
  }
  if (kind === 'SIS') {
    return { label: 'Sis', badgeClass: 'bg-gradient-to-r from-orange-400 to-rose-400 text-white' }
  }
  return { label: 'Friend', badgeClass: 'bg-gradient-to-r from-amber-400 to-orange-400 text-white' }
}

export function ManageConnectionsDrawer({
  open,
  connections,
  onClose,
  onConnectionsChange,
}: ManageConnectionsDrawerProps) {
  const [mounted, setMounted] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) {
      setConfirmDeleteId(null)
      setErrorText(null)
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction
    if (savingOrder || targetIndex < 0 || targetIndex >= connections.length) return

    const prev = connections
    const next = [...connections]
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)

    onConnectionsChange(next)
    setSavingOrder(true)
    setErrorText(null)
    try {
      await reorderConnections(next.map((c) => c.id))
    } catch (err) {
      onConnectionsChange(prev)
      setErrorText(err instanceof Error ? err.message : 'Could not update placement')
    } finally {
      setSavingOrder(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (deletingId) return
    setDeletingId(id)
    setErrorText(null)
    try {
      await removeConnection(id)
      const remaining = connections.filter((c) => c.id !== id)
      onConnectionsChange(remaining)
      setConfirmDeleteId(null)
      if (remaining.length === 0) onClose()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not remove connection')
    } finally {
      setDeletingId(null)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-connections-title"
          className="fixed inset-0 z-[90] flex items-end justify-center"
        >
          <motion.button
            type="button"
            aria-label="Close manage connections"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-night-deep/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            className="relative z-10 flex max-h-[84dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-line bg-surface shadow-2xl"
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-line" />
            </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-5 pt-2 pb-3">
              <div>
                <h2 id="manage-connections-title" className="font-serif text-lg font-bold tracking-tight text-ink">
                  Manage Connections
                </h2>
                <p className="text-[11px] font-medium text-ink-soft">
                  Arrange card placement on your profile or remove a bond.
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-canvas text-ink-soft transition-colors hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {errorText && (
              <p
                role="alert"
                className="mx-5 mb-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700"
              >
                {errorText}
              </p>
            )}

            {/* Connections list */}
            <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
              {connections.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-canvas px-4 py-8 text-center text-xs text-ink-soft">
                  No connections to manage right now.
                </div>
              ) : (
                connections.map((conn, idx) => {
                  const role = getRoleMeta(conn.kind)
                  const isConfirming = confirmDeleteId === conn.id
                  const isDeleting = deletingId === conn.id

                  return (
                    <div
                      key={conn.id}
                      className="flex flex-col gap-2 rounded-[20px] border border-line bg-canvas/70 p-3"
                    >
                      <div className="flex items-center gap-2.5">
                        {/* Placement number */}
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-extrabold text-ink-soft ring-1 ring-line">
                          {idx + 1}
                        </span>

                        <span className="size-10 shrink-0 overflow-hidden rounded-full bg-white ring-2 ring-white shadow-xs">
                          <img
                            src={conn.peer.avatarUrl}
                            alt={conn.peer.name}
                            referrerPolicy="no-referrer"
                            className="size-full object-cover"
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-ink">{conn.peer.name}</p>
                          <span
                            className={cn(
                              'mt-0.5 inline-flex items-center rounded-full px-2 py-[2px] text-[9.5px] font-extrabold leading-none',
                              role.badgeClass,
                            )}
                          >
                            {role.label}
                          </span>
                        </div>

                        {/* Reorder + Delete controls */}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={savingOrder || idx === 0}
                            onClick={() => void handleMove(idx, -1)}
                            aria-label={`Move ${conn.peer.name} up`}
                            className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-soft transition hover:text-ink active:scale-90 disabled:opacity-35"
                          >
                            <ArrowUp className="size-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={savingOrder || idx === connections.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                            aria-label={`Move ${conn.peer.name} down`}
                            className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-soft transition hover:text-ink active:scale-90 disabled:opacity-35"
                          >
                            <ArrowDown className="size-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(deletingId)}
                            onClick={() =>
                              setConfirmDeleteId((curr) => (curr === conn.id ? null : conn.id))
                            }
                            aria-label={`Remove ${conn.peer.name}`}
                            className={cn(
                              'grid size-8 place-items-center rounded-full border transition active:scale-90 disabled:opacity-40',
                              isConfirming
                                ? 'border-rose-300 bg-rose-100 text-rose-700'
                                : 'border-line bg-surface text-rose-500 hover:border-rose-200 hover:bg-rose-50',
                            )}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isConfirming && (
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200/80 bg-rose-50/80 px-3 py-2">
                          <span className="text-[11px] font-semibold text-rose-800">
                            Remove {role.label} bond with {conn.peer.name}?
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink-soft hover:text-ink"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDelete(conn.id)}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1 text-[10.5px] font-bold text-white shadow-xs transition active:scale-95 disabled:opacity-60"
                            >
                              {isDeleting && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                              Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
