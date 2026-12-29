'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Armchair, Clock, Lock, Mic, Trash2, Unlock, X } from 'lucide-react'
import { memo } from 'react'

export const SEAT_EMOJI_OPTIONS = ['😂', '❤️', '🔥', '👏', '😍', '🥳', '👑', '😭', '🤯', '🙌', '✨', '💯'] as const

type RoomSeatEmojiSheetProps = {
  open: boolean
  onClose: () => void
  onSelectEmoji: (emoji: string) => void
}

export const RoomSeatEmojiSheet = memo(function RoomSeatEmojiSheet({
  open,
  onClose,
  onSelectEmoji,
}: RoomSeatEmojiSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          role="dialog"
          aria-modal="true"
          aria-label="Send seat emoji"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:mx-auto md:max-w-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-white/15 bg-[#1b142d] px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl will-change-transform"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <p className="text-sm font-black text-white">Seat Reactions</p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close emoji sheet"
                className="grid size-7 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-0.5 text-[11px] text-white/60">
              Tap an emoji to display it on your seat avatar
            </p>

            <div className="mt-3.5 grid grid-cols-4 gap-2.5">
              {SEAT_EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSelectEmoji(emoji)}
                  className="grid h-13 place-items-center rounded-2xl border border-white/10 bg-white/[0.06] text-3xl transition-transform hover:bg-white/12 active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})

type RoomClearChatModalProps = {
  open: boolean
  isClearing: boolean
  onClose: () => void
  onConfirm: () => void
}

export const RoomClearChatModal = memo(function RoomClearChatModal({
  open,
  isClearing,
  onClose,
  onConfirm,
}: RoomClearChatModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          role="dialog"
          aria-modal="true"
          aria-label="Clear room chat confirmation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-5 md:mx-auto md:max-w-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl border border-rose-300/30 bg-gradient-to-b from-[#2f1d4c] to-[#1a102e] p-5 text-center shadow-[0_24px_56px_rgba(0,0,0,0.6)] will-change-transform"
          >
            <span className="mx-auto grid size-11 place-items-center rounded-2xl border border-rose-300/35 bg-rose-500/20 text-rose-200">
              <Trash2 className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-base font-black text-white">Clear Room Chat?</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-purple-100/80">
              This will clear the chat history for everyone currently in this room.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/15 active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isClearing}
                onClick={onConfirm}
                className="rounded-full bg-linear-to-r from-rose-500 to-pink-600 py-2.5 text-xs font-extrabold text-white shadow-md transition-transform active:scale-95 disabled:opacity-60"
              >
                {isClearing ? 'Clearing...' : 'Clear Chat'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})

type RoomUnmuteRequestModalProps = {
  requestedBy: string | null
  onStayMuted: () => void
  onAcceptUnmute: () => void
}

export const RoomUnmuteRequestModal = memo(function RoomUnmuteRequestModal({
  requestedBy,
  onStayMuted,
  onAcceptUnmute,
}: RoomUnmuteRequestModalProps) {
  return (
    <AnimatePresence>
      {requestedBy && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          role="dialog"
          aria-modal="true"
          aria-label="Unmute microphone request"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/65 p-5 md:mx-auto md:max-w-md"
          onClick={onStayMuted}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl border border-emerald-300/30 bg-gradient-to-b from-[#24163e] to-[#161028] p-5 text-center shadow-[0_24px_56px_rgba(0,0,0,0.6)] will-change-transform"
          >
            <span className="mx-auto grid size-11 place-items-center rounded-2xl border border-emerald-300/35 bg-emerald-500/20 text-emerald-200">
              <Mic className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-base font-black text-white">Unmute Request</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-purple-100/80">
              <span className="font-bold text-white">{requestedBy}</span> is requesting you to unmute your microphone.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onStayMuted}
                className="rounded-full border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/15 active:scale-95"
              >
                Stay Muted
              </button>
              <button
                type="button"
                onClick={onAcceptUnmute}
                className="rounded-full bg-linear-to-r from-emerald-400 to-teal-500 py-2.5 text-xs font-extrabold text-[#0b1f1a] shadow-md transition-transform active:scale-95"
              >
                Unmute Mic
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})

type RoomKickCooldownOverlayProps = {
  remainingSeconds: number
  reason?: string | null
  onBackToRooms: () => void
}

export const RoomKickCooldownOverlay = memo(function RoomKickCooldownOverlay({
  remainingSeconds,
  reason,
  onBackToRooms,
}: RoomKickCooldownOverlayProps) {
  if (remainingSeconds <= 0) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room entry cooldown"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-5 md:mx-auto md:max-w-md"
    >
      <div className="w-full max-w-xs rounded-3xl border border-rose-300/30 bg-gradient-to-b from-[#2f1d4c] to-[#1a102e] p-5 text-center shadow-[0_24px_56px_rgba(0,0,0,0.65)]">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-rose-300/35 bg-rose-500/20 text-rose-200">
          <Clock className="size-5" aria-hidden="true" />
        </span>
        <h2 className="mt-3 text-base font-black text-white">Room Cooldown</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-purple-100/80">
          {reason || 'You were removed from this room.'}
        </p>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3.5 py-1 text-xs font-black text-amber-200 tabular-nums">
          <span>Rejoin in {remainingSeconds}s</span>
        </div>
        <button
          type="button"
          onClick={onBackToRooms}
          className="mt-5 w-full rounded-full bg-white/15 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-white/20 active:scale-95"
        >
          Back to Rooms
        </button>
      </div>
    </div>
  )
})

type AdminEmptySeatSheetProps = {
  seatNumber: number | null
  isLocked: boolean
  onClose: () => void
  onSit: (seatNumber: number) => void
  onToggleLock: (seatNumber: number, nextLocked: boolean) => void
}

/**
 * Compact 2-button action sheet shown only to room admins when tapping an empty seat.
 */
export const AdminEmptySeatSheet = memo(function AdminEmptySeatSheet({
  seatNumber,
  isLocked,
  onClose,
  onSit,
  onToggleLock,
}: AdminEmptySeatSheetProps) {
  return (
    <AnimatePresence>
      {seatNumber !== null && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Manage Seat ${seatNumber}`}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 md:mx-auto md:max-w-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-white/15 bg-[#1b142d] px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-surface shadow-2xl will-change-transform"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <p className="text-sm font-black text-white">Seat #{seatNumber}</p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close seat options"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSit(seatNumber)}
                className="flex items-center justify-center gap-2 rounded-2xl border border-violet-300/35 bg-violet-500/20 px-3 py-3 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/30 active:scale-[0.98]"
              >
                <Armchair className="size-4 text-violet-300" aria-hidden="true" />
                <span>Sit Here</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleLock(seatNumber, !isLocked)}
                className={
                  isLocked
                    ? 'flex items-center justify-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-500/20 px-3 py-3 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/30 active:scale-[0.98]'
                    : 'flex items-center justify-center gap-2 rounded-2xl border border-amber-300/35 bg-amber-500/20 px-3 py-3 text-xs font-extrabold text-amber-100 transition hover:bg-amber-500/30 active:scale-[0.98]'
                }
              >
                {isLocked ? (
                  <>
                    <Unlock className="size-4 text-emerald-300" aria-hidden="true" />
                    <span>Unlock Seat</span>
                  </>
                ) : (
                  <>
                    <Lock className="size-4 text-amber-300" aria-hidden="true" />
                    <span>Lock Seat</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})
