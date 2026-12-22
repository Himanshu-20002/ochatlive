'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Crown,
  Gamepad2,
  Home,
  Loader2,
  Moon,
  Music2,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { type FormEvent, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  OCHAT_PROFILE_ZONES,
  type ProfileZoneIconId,
  resolveProfileZone,
} from '@/Data/profile-zones'
import { cn } from '@/lib/utils'

function ZoneIcon({ icon, className }: { icon: ProfileZoneIconId; className?: string }) {
  switch (icon) {
    case 'home':
      return <Home className={className} aria-hidden="true" />
    case 'moon':
      return <Moon className={className} aria-hidden="true" />
    case 'gamepad':
      return <Gamepad2 className={className} aria-hidden="true" />
    case 'music':
      return <Music2 className={className} aria-hidden="true" />
    case 'users':
      return <Users className={className} aria-hidden="true" />
    case 'crown':
      return <Crown className={className} aria-hidden="true" />
    default:
      return <Sparkles className={className} aria-hidden="true" />
  }
}

type ProfileZoneBadgeProps = {
  zone?: string | null
  isOwner?: boolean
  onChangeZone: (zone: string) => Promise<void>
}

export function ProfileZoneBadge({ zone, isOwner = true, onChangeZone }: ProfileZoneBadgeProps) {
  const activeZone = resolveProfileZone(zone)
  const [isOpen, setIsOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [savingZone, setSavingZone] = useState<string | null>(null)
  const [customZone, setCustomZone] = useState('')
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isOpen])

  const handleSelectZone = async (label: string) => {
    const trimmed = label.trim()
    if (trimmed.length < 2 || trimmed.length > 24) {
      setErrorText('Zone name must be between 2 and 24 characters.')
      return
    }
    setSavingZone(trimmed)
    setErrorText(null)
    try {
      await onChangeZone(trimmed)
      setCustomZone('')
      setIsOpen(false)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not update your zone')
    } finally {
      setSavingZone(null)
    }
  }

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await handleSelectZone(customZone)
  }

  if (!isOwner) {
    return (
      <Link
        href="/dashboard/rooms"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold shadow-xs transition-transform active:scale-95',
          activeZone.pillClass,
        )}
      >
        <ZoneIcon icon={activeZone.icon} className={cn('size-3.5', activeZone.iconClass)} />
        <span>{activeZone.label}</span>
      </Link>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorText(null)
          setCustomZone(activeZone.id === 'custom' ? activeZone.label : '')
          setIsOpen(true)
        }}
        aria-label={`Current zone: ${activeZone.label}. Tap to change zone`}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold shadow-xs transition-transform active:scale-95',
          activeZone.pillClass,
        )}
      >
        <ZoneIcon icon={activeZone.icon} className={cn('size-3.5', activeZone.iconClass)} />
        <span className="max-w-[120px] truncate">{activeZone.label}</span>
        <ChevronDown className="size-3 opacity-65" aria-hidden="true" />
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="zone-picker-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Choose your OchatLive Zone"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 backdrop-blur-xs"
                onClick={() => setIsOpen(false)}
              >
                <motion.div
                  key="zone-picker-sheet"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-x border-line bg-surface shadow-lavender"
                >
                  {/* Grab Handle */}
                  <div className="flex justify-center pt-2.5 pb-1">
                    <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
                  </div>

                  {/* Header */}
                  <div className="shrink-0 px-4 pt-1 pb-3 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-lg font-semibold leading-tight text-ink">
                          Choose Your Zone
                        </h2>
                        <p className="text-[11px] text-ink-soft">
                          Show visitors your current vibe on your profile
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        aria-label="Close zone picker"
                        className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
                      >
                        <X className="size-4" />
                      </button>
                    </div>

                    {errorText && (
                      <p
                        role="alert"
                        className="mt-2.5 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                      >
                        {errorText}
                      </p>
                    )}
                  </div>

                  {/* Scrollable Body */}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-5">
                    <div className="grid grid-cols-2 gap-2.5">
                      {OCHAT_PROFILE_ZONES.map((option) => {
                        const isSelected = activeZone.label.toLowerCase() === option.label.toLowerCase()
                        const isSavingThis = savingZone === option.label
                        return (
                          <button
                            key={option.id}
                            type="button"
                            disabled={savingZone !== null}
                            onClick={() => handleSelectZone(option.label)}
                            className={cn(
                              'relative flex flex-col items-start gap-1.5 rounded-[18px] border p-3 text-left transition-all active:scale-[0.98] disabled:opacity-65',
                              option.cardClass,
                              isSelected && 'ring-2 ring-lavender',
                            )}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span className="grid size-8 place-items-center rounded-xl bg-surface/90 shadow-xs">
                                {isSavingThis ? (
                                  <Loader2 className="size-4 animate-spin text-lavender" />
                                ) : (
                                  <ZoneIcon icon={option.icon} className={cn('size-4', option.iconClass)} />
                                )}
                              </span>
                              {isSelected && (
                                <span className="grid size-5 place-items-center rounded-full bg-lavender text-white">
                                  <Check className="size-3 stroke-[3]" />
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-extrabold text-ink">{option.label}</span>
                            <span className="text-[10px] leading-snug text-ink-soft">{option.tagline}</span>
                          </button>
                        )
                      })}
                    </div>

                    {/* Custom Zone Input */}
                    <form onSubmit={handleCustomSubmit} className="mt-4 rounded-[18px] border border-line bg-canvas p-3">
                      <label htmlFor="custom-zone-input" className="block text-[11px] font-bold text-ink">
                        Or create your own custom zone
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id="custom-zone-input"
                          type="text"
                          minLength={2}
                          maxLength={24}
                          value={customZone}
                          onChange={(e) => setCustomZone(e.target.value)}
                          placeholder="e.g. Midnight Club"
                          className="min-w-0 flex-1 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-lavender focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingZone !== null || customZone.trim().length < 2}
                          className="bg-brand-primary inline-flex shrink-0 items-center justify-center rounded-full px-4 py-2 text-xs font-bold text-white shadow-xs transition-transform active:scale-95 disabled:opacity-50"
                        >
                          {savingZone && savingZone === customZone.trim() ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            'Save'
                          )}
                        </button>
                      </div>
                    </form>

                    {/* Quick Jump to Live Rooms */}
                    <Link
                      href="/dashboard/rooms"
                      onClick={() => setIsOpen(false)}
                      className="mt-3 flex items-center justify-between rounded-[18px] border border-line bg-surface px-3.5 py-2.5 text-xs font-bold text-plum-text transition-colors hover:bg-canvas"
                    >
                      <span>Explore Live Rooms</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
