'use client'

import { MomentCommentsSheet } from './moment-comments-sheet'
import { MomentComposerSheet } from './moment-composer-sheet'
import { MomentNotificationsSheet } from './moment-notifications-sheet'
import { MomentSafetySheet } from './moment-safety-sheet'
import { MomentShareSheet } from './moment-share-sheet'
import { useMomentToast } from './moments-provider'

function MomentsToastBanner() {
  const { toastMessage, toastUndoAction } = useMomentToast()
  if (!toastMessage) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-night-deep/92 px-4 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-lavender"
    >
      <span>{toastMessage}</span>
      {toastUndoAction && (
        <button
          type="button"
          onClick={toastUndoAction}
          className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-extrabold text-blush hover:bg-white/30"
        >
          Undo
        </button>
      )}
    </div>
  )
}

export function MomentsSheetsHost() {
  return (
    <>
      <MomentComposerSheet />
      <MomentCommentsSheet />
      <MomentShareSheet />
      <MomentSafetySheet />
      <MomentNotificationsSheet />
      <MomentsToastBanner />
    </>
  )
}
