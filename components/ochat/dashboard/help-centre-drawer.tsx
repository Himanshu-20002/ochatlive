'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ChevronRight,
  FileText,
  LifeBuoy,
  Loader2,
  Mail,
  Shield,
  Trash2,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { deleteMyAccount } from '@/lib/auth-client'

type HelpCentreDrawerProps = {
  isOpen: boolean
  isGuest?: boolean
  onClose: () => void
  onAccountDeleted: () => void
}

export function HelpCentreDrawer({
  isOpen,
  isGuest = false,
  onClose,
  onAccountDeleted,
}: HelpCentreDrawerProps) {
  const [mounted, setMounted] = useState(false)
  const [confirmStep, setConfirmStep] = useState(false)
  const [confirmInput, setConfirmInput] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setConfirmStep(false)
      setConfirmInput('')
      setErrorText(null)
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isOpen])

  const handleDeleteAccount = async () => {
    if (confirmInput.trim().toUpperCase() !== 'DELETE' || deleting) return
    setDeleting(true)
    setErrorText(null)
    try {
      await deleteMyAccount()
      onClose()
      onAccountDeleted()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not delete account')
    } finally {
      setDeleting(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="help-centre-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Help centre"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            key="help-centre-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-x border-line bg-surface shadow-lavender"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
            </div>

            <div className="shrink-0 px-4 pt-1 pb-3 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-full bg-lavender/15 text-lavender">
                    <LifeBuoy className="size-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-serif text-lg font-semibold leading-tight text-ink">Help Centre</h2>
                    <p className="text-[11px] text-ink-soft">Support, safety resources &amp; account controls</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close help centre"
                  className="grid size-8 place-items-center rounded-full border border-line text-ink-soft hover:bg-canvas hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-5">
              {/* Support & Legal Links */}
              <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-canvas/70">
                <li>
                  <Link
                    href="/privacy"
                    onClick={onClose}
                    className="flex items-center gap-3 px-3.5 py-3 text-xs font-bold text-ink transition-colors hover:bg-canvas"
                  >
                    <Shield className="size-4 text-lavender" aria-hidden="true" />
                    <span className="flex-1">Privacy Policy</span>
                    <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    onClick={onClose}
                    className="flex items-center gap-3 px-3.5 py-3 text-xs font-bold text-ink transition-colors hover:bg-canvas"
                  >
                    <FileText className="size-4 text-lavender" aria-hidden="true" />
                    <span className="flex-1">Terms of Service</span>
                    <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <a
                    href="mailto:support@ochatlive.com?subject=OchatLive%20Support"
                    className="flex items-center gap-3 px-3.5 py-3 text-xs font-bold text-ink transition-colors hover:bg-canvas"
                  >
                    <Mail className="size-4 text-lavender" aria-hidden="true" />
                    <span className="flex-1">Contact Support</span>
                    <span className="text-[10px] font-medium text-ink-soft">support@ochatlive.com</span>
                  </a>
                </li>
              </ul>

              {/* Danger Zone — Permanent Account Deletion */}
              {!isGuest && (
                <div className="mt-5 rounded-[18px] border border-rose-200 bg-rose-50/75 p-4">
                  <div className="flex items-center gap-2 text-rose-700">
                    <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                    <h3 className="text-xs font-extrabold tracking-wide uppercase">Danger Zone</h3>
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-rose-900/80">
                    Permanently delete your OchatLive account, profile photos, chats, stories, Gold Coins, Crowns, and XP.
                    This action cannot be undone.
                  </p>

                  {errorText && (
                    <p
                      role="alert"
                      className="mt-2.5 rounded-xl bg-rose-100 px-3 py-2 text-[11px] font-semibold text-rose-800"
                    >
                      {errorText}
                    </p>
                  )}

                  {!confirmStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmStep(true)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-rose-300 bg-white py-2.5 text-xs font-extrabold text-rose-600 transition-colors hover:bg-rose-600 hover:text-white active:scale-[0.98]"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Delete Account
                    </button>
                  ) : (
                    <div className="mt-3 flex flex-col gap-2.5 rounded-2xl border border-rose-200 bg-white p-3">
                      <label className="flex flex-col gap-1 text-[11px] font-bold text-rose-900">
                        Type <span className="font-black text-rose-600">DELETE</span> to confirm
                        <input
                          type="text"
                          value={confirmInput}
                          onChange={(e) => setConfirmInput(e.target.value)}
                          placeholder="DELETE"
                          autoComplete="off"
                          className="rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-xs font-bold tracking-wider text-rose-950 uppercase placeholder:text-rose-300 focus:border-rose-500 focus:outline-none"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => {
                            setConfirmStep(false)
                            setConfirmInput('')
                            setErrorText(null)
                          }}
                          className="rounded-full border border-line bg-canvas py-2 text-xs font-bold text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={confirmInput.trim().toUpperCase() !== 'DELETE' || deleting}
                          onClick={handleDeleteAccount}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-rose-600 py-2 text-xs font-extrabold text-white shadow-xs transition-transform active:scale-95 disabled:opacity-45"
                        >
                          {deleting ? (
                            <>
                              <Loader2 className="size-3.5 animate-spin" />
                              Deleting...
                            </>
                          ) : (
                            'Delete Forever'
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
