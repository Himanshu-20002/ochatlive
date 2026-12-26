'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Ban,
  Edit3,
  EyeOff,
  Flag,
  Loader2,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import type { MomentReportReason } from '@/lib/moments-client'
import { useDashboardSession } from '../dashboard-session-provider'
import { useMoments } from './moments-provider'

const REPORT_REASONS: MomentReportReason[] = [
  'Spam',
  'Harassment',
  'Inappropriate content',
  'Misleading content',
  'Other',
]

export function MomentSafetySheet() {
  const { user } = useDashboardSession()
  const router = useRouter()
  const pathname = usePathname()
  const {
    safetyMoment,
    closeSafety,
    openEditComposer,
    openShare,
    deleteMoment,
    hideMoment,
    blockUser,
    reportMoment,
    showMomentToast,
  } = useMoments()

  const [mounted, setMounted] = useState(false)
  const [reportingMode, setReportingMode] = useState(false)
  const [reportDetails, setReportDetails] = useState('')
  const [confirmAction, setConfirmAction] = useState<'delete' | 'block' | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!safetyMoment) {
      setReportingMode(false)
      setReportDetails('')
      setConfirmAction(null)
      setBusy(false)
    }
  }, [safetyMoment])

  if (!mounted) return null

  const isOwner = Boolean(safetyMoment && user?.id === safetyMoment.authorId)
  const isInternalModerator = user?.officialTier === 'INTERNAL'
  const canDelete = isOwner || isInternalModerator

  const handleDelete = async () => {
    if (!safetyMoment || busy) return
    setBusy(true)
    const targetId = safetyMoment.id
    try {
      await deleteMoment(targetId)
      closeSafety()
      if (pathname === `/dashboard/moments/${targetId}`) {
        router.push('/dashboard')
      }
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not delete Moment.')
    } finally {
      setBusy(false)
    }
  }

  const handleBlock = async () => {
    if (!safetyMoment || busy) return
    setBusy(true)
    try {
      await blockUser(safetyMoment.authorId, safetyMoment.authorName)
      closeSafety()
      if (pathname === `/dashboard/moments/${safetyMoment.id}`) {
        router.push('/dashboard')
      }
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not block user.')
    } finally {
      setBusy(false)
    }
  }

  const handleHide = async () => {
    if (!safetyMoment || busy) return
    setBusy(true)
    const targetId = safetyMoment.id
    try {
      await hideMoment(targetId)
      closeSafety()
      if (pathname === `/dashboard/moments/${targetId}`) {
        router.push('/dashboard')
      }
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not hide Moment.')
    } finally {
      setBusy(false)
    }
  }

  const handleReport = async (reason: MomentReportReason) => {
    if (!safetyMoment || busy) return
    setBusy(true)
    try {
      await reportMoment(safetyMoment.id, reason, reportDetails.trim() || undefined)
      closeSafety()
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not submit report.')
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <AnimatePresence>
      {safetyMoment && (
        <motion.div
          key="moment-safety-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-night-deep/60 backdrop-blur-xs sm:items-center"
          onClick={() => !busy && closeSafety()}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-t-3xl border border-line bg-surface p-4 shadow-lavender sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink">
                {confirmAction === 'delete'
                  ? 'Delete Post?'
                  : confirmAction === 'block'
                    ? `Block ${safetyMoment.authorName}?`
                    : reportingMode
                      ? 'Report Post'
                      : 'Post Options'}
              </h2>
              <button
                type="button"
                disabled={busy}
                onClick={closeSafety}
                aria-label="Close options"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {confirmAction === 'delete' ? (
              <div className="space-y-3">
                <p className="text-xs text-ink-soft">
                  This Post will be removed from feeds and profiles. This action cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmAction(null)}
                    className="flex-1 rounded-2xl border border-line bg-canvas py-2.5 text-xs font-bold text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-rose-600 py-2.5 text-xs font-extrabold text-white"
                  >
                    {busy && <Loader2 className="size-3.5 animate-spin" />}
                    Delete
                  </button>
                </div>
              </div>
            ) : confirmAction === 'block' ? (
              <div className="space-y-3">
                <p className="text-xs text-ink-soft">
                  You and {safetyMoment.authorName} will no longer see each other&apos;s Moments or interact on Moments.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmAction(null)}
                    className="flex-1 rounded-2xl border border-line bg-canvas py-2.5 text-xs font-bold text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBlock()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-rose-600 py-2.5 text-xs font-extrabold text-white"
                  >
                    {busy && <Loader2 className="size-3.5 animate-spin" />}
                    Block User
                  </button>
                </div>
              </div>
            ) : reportingMode ? (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full resize-none rounded-2xl border border-line bg-canvas p-2.5 text-xs text-ink outline-none focus:border-lavender"
                />
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReport(reason)}
                    className="flex w-full items-center justify-between rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-xs font-bold text-ink transition hover:bg-lavender-light/20 disabled:opacity-50"
                  >
                    {reason}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = safetyMoment
                      closeSafety()
                      openEditComposer(target)
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-xs font-bold text-ink hover:bg-lavender-light/15"
                  >
                    <Edit3 className="size-4 text-lavender" aria-hidden="true" />
                    Edit Post
                  </button>
                )}

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('delete')}
                    className="flex w-full items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-xs font-bold text-rose-600"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {isOwner ? 'Delete Post' : 'Remove Post (Moderator)'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const target = safetyMoment
                    closeSafety()
                    openShare(target)
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-xs font-bold text-ink hover:bg-lavender-light/15"
                >
                  <Share2 className="size-4 text-plum-text" aria-hidden="true" />
                  Share Post
                </button>

                {!isOwner && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleHide()}
                      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-xs font-bold text-ink hover:bg-lavender-light/15"
                    >
                      <EyeOff className="size-4 text-ink-soft" aria-hidden="true" />
                      Hide Post
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportingMode(true)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-xs font-bold text-amber-700 hover:bg-amber-50"
                    >
                      <Flag className="size-4" aria-hidden="true" />
                      Report Post
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('block')}
                      className="flex w-full items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-xs font-bold text-rose-600"
                    >
                      <Ban className="size-4" aria-hidden="true" />
                      Block {safetyMoment.authorName}
                    </button>
                  </>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
