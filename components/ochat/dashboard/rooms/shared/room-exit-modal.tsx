'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { LogOut, Minimize2, Sparkles } from 'lucide-react'
import { memo } from 'react'

type RoomExitModalProps = {
  open: boolean
  roomTitle: string
  seatNote?: string | null
  onStay: () => void
  onMinimize: () => void
  onExit: () => void
}

export const RoomExitModal = memo(function RoomExitModal({
  open,
  roomTitle,
  seatNote,
  onStay,
  onMinimize,
  onExit,
}: RoomExitModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="room-exit-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm md:mx-auto md:max-w-md"
          onClick={onStay}
        >
          <motion.div
            key="room-exit-card"
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 14 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[330px] overflow-hidden rounded-[28px] border border-white/20 bg-gradient-to-b from-[#2E1A4E] to-[#1D1032] p-5 text-center text-white shadow-2xl"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 h-24 w-48 -translate-x-1/2 rounded-full bg-fuchsia-500/25 blur-2xl"
            />

            <span className="relative mx-auto grid size-12 place-items-center rounded-2xl border border-fuchsia-300/35 bg-gradient-to-br from-violet-500/30 to-fuchsia-500/25 text-fuchsia-200 shadow-inner">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>

            <h2 className="relative mt-3 font-serif text-xl font-semibold tracking-tight text-white">
              Leave {roomTitle}?
            </h2>
            <p className="relative mt-1.5 text-xs leading-relaxed text-purple-100/80">
              {seatNote
                ? `${seatNote} Minimize to keep your seat & voice live while browsing.`
                : 'Minimize to keep your voice connected while you explore other pages.'}
            </p>

            <div className="relative mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onMinimize}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-violet-300/40 bg-gradient-to-r from-violet-500 to-fuchsia-500 py-3 text-xs font-extrabold text-white shadow-md transition hover:brightness-110 active:scale-[0.98]"
              >
                <Minimize2 className="size-4" aria-hidden="true" />
                Minimize &amp; Keep Voice
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onStay}
                  className="rounded-2xl border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 active:scale-95"
                >
                  Stay
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-300/30 bg-gradient-to-r from-rose-500 to-pink-600 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:brightness-110 active:scale-95"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Exit Room
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})
