'use client'

import { Mic, MicOff, Smile, Volume2, VolumeX } from 'lucide-react'
import { memo } from 'react'

import { cn } from '@/lib/utils'
import { RoomChatComposer } from './room-chat-composer'

type RoomControlDockProps = {
  onSendChat: (text: string) => void
  isMicOn: boolean
  onToggleMic: () => void
  isAudioOn: boolean
  onToggleAudio: () => void
  showEmojiPicker: boolean
  onToggleEmojiPicker: () => void
  composerPlaceholder?: string
  composerWrapperClassName?: string
  composerSendButtonClassName?: string
}

/**
 * Unified, right-handed room bottom control dock:
 * [ Say something... ➤ ]  [ Mic ]  [ Emoji ]  [ Speaker ]
 */
export const RoomControlDock = memo(function RoomControlDock({
  onSendChat,
  isMicOn,
  onToggleMic,
  isAudioOn,
  onToggleAudio,
  showEmojiPicker,
  onToggleEmojiPicker,
  composerPlaceholder,
  composerWrapperClassName,
  composerSendButtonClassName,
}: RoomControlDockProps) {
  return (
    <div className="flex items-center gap-1.5">
      <RoomChatComposer
        onSend={onSendChat}
        placeholder={composerPlaceholder}
        wrapperClassName={composerWrapperClassName}
        sendButtonClassName={composerSendButtonClassName}
      />

      <button
        type="button"
        onClick={onToggleMic}
        aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
        aria-pressed={isMicOn}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
          isMicOn
            ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-200'
            : 'border-white/15 bg-white/10 text-white/80',
        )}
      >
        {isMicOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
      </button>

      <button
        type="button"
        onClick={onToggleEmojiPicker}
        aria-label="Send seat emoji"
        aria-expanded={showEmojiPicker}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
          showEmojiPicker
            ? 'border-amber-300/60 bg-amber-400/25 text-amber-200'
            : 'border-white/15 bg-white/10 text-white/80',
        )}
      >
        <Smile className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleAudio}
        aria-label={isAudioOn ? 'Mute room audio' : 'Unmute room audio'}
        aria-pressed={isAudioOn}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
          isAudioOn
            ? 'border-white/15 bg-white/10 text-white/90'
            : 'border-rose-300/40 bg-rose-500/20 text-rose-200',
        )}
      >
        {isAudioOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
      </button>
    </div>
  )
})
