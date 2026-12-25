'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, Palette, X } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { ROOM_THEMES, type RoomThemeId } from '@/Data/room-themes'
import { cn } from '@/lib/utils'

type RoomThemeSheetProps = {
  open: boolean
  activeThemeId: string
  isSaving?: boolean
  onClose: () => void
  onSelectTheme: (themeId: RoomThemeId) => void
}

export const RoomThemeSheet = memo(function RoomThemeSheet({
  open,
  activeThemeId,
  isSaving = false,
  onClose,
  onSelectTheme,
}: RoomThemeSheetProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center md:mx-auto md:max-w-md"
          role="dialog"
          aria-modal="true"
          aria-label="Room Theme"
        >
          <motion.button
            type="button"
            aria-label="Close theme picker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className="relative w-full rounded-t-[28px] border-t border-white/15 bg-[#1b142d] px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-surface shadow-2xl will-change-transform"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl border border-amber-300/30 bg-amber-400/15 text-amber-200">
                  <Palette className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-white">Room Theme</h2>
                  <p className="text-[11px] text-white/60">
                    Choose a backdrop for everyone in the room
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-white/80 transition active:scale-95"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-[58dvh] space-y-2 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {ROOM_THEMES.map((theme) => {
                const isSelected = theme.id === activeThemeId
                return (
                  <button
                    key={theme.id}
                    type="button"
                    disabled={isSaving}
                    onClick={() => onSelectTheme(theme.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-all active:scale-[0.99] disabled:opacity-60',
                      isSelected
                        ? 'border-amber-300/60 bg-white/12 shadow-sm'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      style={{ background: theme.swatchGradient }}
                      className="size-11 shrink-0 rounded-xl border border-white/20 shadow-inner"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white">{theme.name}</p>
                      <p className="truncate text-[11px] text-white/60">{theme.description}</p>
                    </div>
                    {isSelected && (
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-400 text-[#1b142d]">
                        {isSaving ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
                        )}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
})
