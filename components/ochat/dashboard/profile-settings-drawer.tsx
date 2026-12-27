'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  ChevronRight,
  LifeBuoy,
  LogOut,
  Pencil,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type SettingsItem = {
  id: 'edit' | 'privacy' | 'notifications' | 'help'
  label: string
  icon: LucideIcon
}

const SETTINGS_ITEMS: SettingsItem[] = [
  { id: 'edit', label: 'Edit profile', icon: Pencil },
  { id: 'privacy', label: 'Privacy and safety', icon: ShieldCheck },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'help', label: 'Help centre', icon: LifeBuoy },
]

type ProfileSettingsDrawerProps = {
  open: boolean
  isGuest: boolean
  onClose: () => void
  onEditProfile: () => void
  onOpenBlockedUsers?: () => void
  onOpenNotifications?: () => void
  onOpenHelp: () => void
  onLogout: () => void
}

export function ProfileSettingsDrawer({
  open,
  isGuest,
  onClose,
  onEditProfile,
  onOpenBlockedUsers,
  onOpenNotifications,
  onOpenHelp,
  onLogout,
}: ProfileSettingsDrawerProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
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

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-settings-title"
          className="fixed inset-0 z-[90] flex items-end justify-center"
        >
          <motion.button
            type="button"
            aria-label="Close settings"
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
            className="relative z-10 w-full max-w-md overflow-hidden rounded-t-[28px] border-t border-line bg-canvas px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 id="profile-settings-title" className="font-serif text-lg font-bold tracking-tight text-ink">
                Settings
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-soft transition-colors hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            <ul className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface shadow-card">
              {SETTINGS_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.id === 'edit' && !isGuest) {
                          onClose()
                          onEditProfile()
                        } else if (item.id === 'privacy' && !isGuest) {
                          onClose()
                          onOpenBlockedUsers?.()
                        } else if (item.id === 'notifications' && !isGuest) {
                          onClose()
                          onOpenNotifications?.()
                        } else if (item.id === 'help') {
                          onClose()
                          onOpenHelp()
                        }
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                    >
                      <Icon className="size-4 text-plum" aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>

            {isGuest ? (
              <Link
                href="/"
                onClick={onClose}
                className="mt-3 flex items-center justify-center gap-2 rounded-full border border-line bg-surface py-3 text-xs font-bold text-plum-text shadow-xs transition-colors hover:bg-cream/40"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Exit dashboard
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onLogout()
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-surface py-3 text-xs font-bold text-rose-600 shadow-xs transition-colors hover:bg-rose-50"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
