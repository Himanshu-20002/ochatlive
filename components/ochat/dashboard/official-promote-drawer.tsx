'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Coins, Loader2, Search, ShieldCheck, Sparkles, UserMinus, X } from 'lucide-react'
import { memo, useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import {
  type AdminOfficialUser,
  fetchExternalOfficials,
  lookupUserForOfficial,
  promoteUserToExternalOfficial,
  revokeExternalOfficial,
} from '@/lib/users-client'

type OfficialPromoteDrawerProps = {
  open: boolean
  onClose: () => void
}

export const OfficialPromoteDrawer = memo(function OfficialPromoteDrawer({
  open,
  onClose,
}: OfficialPromoteDrawerProps) {
  const [mounted, setMounted] = useState(false)
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<AdminOfficialUser[]>([])
  const [officials, setOfficials] = useState<AdminOfficialUser[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [searching, setSearching] = useState(false)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const loadOfficials = useCallback(async () => {
    setLoadingList(true)
    try {
      const list = await fetchExternalOfficials()
      setOfficials(list)
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load officials' })
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setMessage(null)
    void loadOfficials()
  }, [open, loadOfficials])

  // Close on Escape and lock background body scroll while open
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  // Debounced lookup by numeric ID or name with AbortController
  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (!q) {
      setSearchResults([])
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const users = await lookupUserForOfficial(q, controller.signal)
        if (!controller.signal.aborted) setSearchResults(users)
      } catch (err) {
        if (!controller.signal.aborted && !(err instanceof DOMException && err.name === 'AbortError')) {
          setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Search failed' })
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 300)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [open, query])

  const handlePromote = async (target: AdminOfficialUser) => {
    if (busyUserId) return
    setBusyUserId(target.id)
    setMessage(null)
    try {
      const updated = await promoteUserToExternalOfficial(target.id)
      setSearchResults((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      setOfficials((prev) => [updated, ...prev.filter((u) => u.id !== updated.id)])
      setMessage({
        kind: 'ok',
        text: `${updated.name} is now External Official (Lv.${updated.level}, ${updated.purchasedGoldCoins} coins)`,
      })
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Promotion failed' })
    } finally {
      setBusyUserId(null)
    }
  }

  const handleRevoke = async (target: AdminOfficialUser) => {
    if (busyUserId) return
    setBusyUserId(target.id)
    setMessage(null)
    try {
      const updated = await revokeExternalOfficial(target.id)
      setSearchResults((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      setOfficials((prev) => prev.filter((u) => u.id !== updated.id))
      setMessage({ kind: 'ok', text: `Removed External Official status from ${updated.name}` })
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Could not remove status' })
    } finally {
      setBusyUserId(null)
    }
  }

  const renderUserRow = (u: AdminOfficialUser) => {
    const isBusy = busyUserId === u.id
    return (
      <div
        key={u.id}
        className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5"
      >
        <img
          src={u.avatarUrl || PRESET_AVATARS[0].src}
          alt={u.name}
          className="size-10 shrink-0 rounded-full border border-white/15 object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{u.name}</p>
          <p className="flex items-center gap-2 text-[11px] text-white/60 tabular-nums">
            <span>ID:{u.numericId}</span>
            <span>LV.{u.level}</span>
            <span className="inline-flex items-center gap-0.5 text-amber-200">
              <Coins className="size-3" aria-hidden="true" />
              {u.purchasedGoldCoins}
            </span>
          </p>
        </div>

        {u.officialTier === 'INTERNAL' ? (
          <span className="shrink-0 rounded-full border border-sky-300/40 bg-sky-500/20 px-2.5 py-1 text-[10px] font-black text-sky-200">
            INTERNAL
          </span>
        ) : u.officialTier === 'EXTERNAL' ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleRevoke(u)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300/35 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 transition hover:bg-rose-500/25 active:scale-95 disabled:opacity-60"
          >
            {isBusy ? <Loader2 className="size-3 animate-spin" /> : <UserMinus className="size-3" />}
            Remove
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handlePromote(u)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-3 py-1.5 text-[10.5px] font-black text-[#24153a] shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60"
          >
            {isBusy ? <Loader2 className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />}
            Make Official
          </button>
        )}
      </div>
    )
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="External Official Manager"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/65 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-amber-300/30 bg-[#1a112b] text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-amber-400/20 text-amber-300">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-black">External Official Manager</h2>
                  <p className="text-[10.5px] text-white/60">Internal Official only</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
              {/* Perks summary chip */}
              <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200">
                <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Grants: Level 5 · 300 Coins · External Tag & Frame</span>
              </div>

              {/* Search by Numeric ID or Name */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter user ID (e.g. 606069) or name..."
                  className="w-full rounded-full border border-white/15 bg-white/[0.08] py-2.5 pr-9 pl-10 text-xs font-medium text-white placeholder:text-white/45 focus:border-amber-300/60 focus:outline-none"
                />
                {searching && (
                  <Loader2 className="absolute top-1/2 right-3.5 size-3.5 -translate-y-1/2 animate-spin text-amber-300" />
                )}
              </div>

              {message && (
                <p
                  role="status"
                  className={
                    message.kind === 'ok'
                      ? 'rounded-xl border border-emerald-300/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200'
                      : 'rounded-xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200'
                  }
                >
                  {message.text}
                </p>
              )}

              {/* Search Results */}
              {query.trim() && (
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold tracking-wide text-white/55 uppercase">
                    Search Results
                  </p>
                  {searchResults.length === 0 && !searching ? (
                    <p className="py-4 text-center text-xs text-white/50">No matching users found.</p>
                  ) : (
                    searchResults.map(renderUserRow)
                  )}
                </div>
              )}

              {/* Current External Officials */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold tracking-wide text-white/55 uppercase">
                  External Officials ({officials.length})
                </p>
                {loadingList ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="size-5 animate-spin text-amber-300" />
                  </div>
                ) : officials.length === 0 ? (
                  <p className="py-4 text-center text-xs text-white/50">
                    No external officials yet.
                  </p>
                ) : (
                  officials.map(renderUserRow)
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
})
