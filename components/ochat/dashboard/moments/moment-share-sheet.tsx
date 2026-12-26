'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, Loader2, Search, Send, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { fetchConversations, searchChatUsers } from '@/lib/chat-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'
import { useMoments } from './moments-provider'

type ShareRecipient = {
  id: string
  name: string
  avatarUrl: string
  subtitle?: string
}

export function MomentShareSheet() {
  const { user } = useDashboardSession()
  const {
    shareMomentObj,
    closeShare,
    shareMomentViaDm,
    shareMomentCopyLink,
    showMomentToast,
  } = useMoments()

  const [mounted, setMounted] = useState(false)
  const [recipients, setRecipients] = useState<ShareRecipient[]>([])
  const [loadingRecipients, setLoadingRecipients] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [copied, setCopied] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Load recent chat contacts initially
  useEffect(() => {
    if (!shareMomentObj) {
      setSelectedIds([])
      setCopied(false)
      setQuery('')
      setRecipients([])
      return
    }

    let cancelled = false
    setLoadingRecipients(true)
    void fetchConversations({ filter: 'all' })
      .then((res) => {
        if (cancelled) return
        const contacts: ShareRecipient[] = []
        const seen = new Set<string>()
        for (const c of res.conversations) {
          if (c.peer && c.peer.id !== user?.id && !seen.has(c.peer.id)) {
            seen.add(c.peer.id)
            contacts.push({
              id: c.peer.id,
              name: c.peer.name,
              avatarUrl: c.peer.avatarUrl || PRESET_AVATARS[0].src,
              subtitle: c.peer.zone || 'Recent chat',
            })
          }
        }
        setRecipients(contacts)
      })
      .catch(() => {
        if (!cancelled) setRecipients([])
      })
      .finally(() => {
        if (!cancelled) setLoadingRecipients(false)
      })

    return () => {
      cancelled = true
    }
  }, [shareMomentObj, user?.id])

  // Search eligible users when query is entered
  useEffect(() => {
    const q = query.trim()
    if (!shareMomentObj || !q) return

    let cancelled = false
    setLoadingRecipients(true)
    const timer = window.setTimeout(() => {
      void searchChatUsers(q)
        .then((users) => {
          if (cancelled) return
          setRecipients(
            users
              .filter((u) => u.id !== user?.id)
              .map((u) => ({
                id: u.id,
                name: u.name,
                avatarUrl: u.avatarUrl || PRESET_AVATARS[0].src,
                subtitle: `ID: ${u.numericId}`,
              })),
          )
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingRecipients(false)
        })
    }, 220)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, shareMomentObj, user?.id])

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length >= 10
          ? prev
          : [...prev, id],
    )
  }

  const handleCopyLink = async () => {
    if (!shareMomentObj) return
    try {
      const relativeLink = await shareMomentCopyLink(shareMomentObj.id)
      const fullUrl =
        typeof window !== 'undefined' ? `${window.location.origin}${relativeLink}` : relativeLink
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      showMomentToast('Post link copied')
      window.setTimeout(() => setCopied(false), 1800)
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Unable to copy link')
    }
  }

  const handleSendShare = async () => {
    if (!shareMomentObj || selectedIds.length === 0 || sending) return
    setSending(true)
    try {
      await shareMomentViaDm(shareMomentObj.id, selectedIds)
      showMomentToast(`Shared to ${selectedIds.length} ${selectedIds.length === 1 ? 'chat' : 'chats'}`)
      closeShare()
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not share Moment.')
    } finally {
      setSending(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {shareMomentObj && (
        <motion.div
          key="moment-share-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-night-deep/60 backdrop-blur-xs sm:items-center"
          onClick={closeShare}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lavender sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <h2 className="text-sm font-extrabold text-ink">Share Post</h2>
              <button
                type="button"
                onClick={closeShare}
                aria-label="Close share sheet"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Search contacts */}
              <div className="flex items-center gap-2 rounded-full border border-line bg-canvas px-3.5 py-2">
                <Search className="size-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search people by name or ID..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-ink-soft">
                  {query.trim() ? 'Search Results' : 'Recent Chats'}
                </p>

                {loadingRecipients ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
                  </div>
                ) : recipients.length === 0 ? (
                  <p className="rounded-2xl border border-line bg-canvas p-4 text-center text-xs text-ink-soft">
                    {query.trim() ? 'No matching users found.' : 'No recent chats. Search for someone above.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recipients.map((contact) => {
                      const isSelected = selectedIds.includes(contact.id)
                      return (
                        <button
                          key={contact.id}
                          type="button"
                          onClick={() => toggleRecipient(contact.id)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-2xl border p-2.5 text-left transition',
                            isSelected
                              ? 'border-lavender bg-lavender-light/25'
                              : 'border-line bg-canvas hover:bg-lavender-light/10',
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <img
                              src={contact.avatarUrl}
                              alt={contact.name}
                              className="size-9 rounded-full border border-line object-cover"
                            />
                            <div>
                              <p className="text-xs font-bold text-ink">{contact.name}</p>
                              {contact.subtitle && (
                                <p className="text-[10px] text-ink-soft">{contact.subtitle}</p>
                              )}
                            </div>
                          </div>
                          <span
                            className={cn(
                              'grid size-5 place-items-center rounded-full border',
                              isSelected
                                ? 'border-lavender bg-lavender text-white'
                                : 'border-line bg-surface',
                            )}
                          >
                            {isSelected && <Check className="size-3" aria-hidden="true" />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-canvas py-3 text-xs font-bold text-plum-text transition hover:bg-lavender-light/20"
              >
                {copied ? (
                  <>
                    <Check className="size-4 text-emerald-600" aria-hidden="true" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden="true" />
                    Copy Post Link
                  </>
                )}
              </button>
            </div>

            <div className="border-t border-line bg-surface p-3.5">
              <button
                type="button"
                disabled={selectedIds.length === 0 || sending}
                onClick={() => void handleSendShare()}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-lavender to-plum-text py-3 text-xs font-extrabold text-white shadow-card disabled:opacity-45"
              >
                {sending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="size-3.5" aria-hidden="true" />
                )}
                {sending
                  ? 'Sending...'
                  : selectedIds.length > 0
                    ? `Send to ${selectedIds.length} ${selectedIds.length === 1 ? 'person' : 'people'}`
                    : 'Select people to send'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
