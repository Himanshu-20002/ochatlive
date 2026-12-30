'use client'

import { Minus, Music2, Plus, Square } from 'lucide-react'
import { memo } from 'react'

import type { RoomMusicState } from './use-room-music'

type RoomMusicHubCardProps = {
  music: RoomMusicState | null
  onOpenPicker: () => void
  onAdjustVolume: (delta: number) => void
  onStopMusic: () => void
}

/**
 * Compact Room Music card shown inside the 2x2 Grid Hub sheet for official members.
 * Reuses the existing ProfileMusicPlayer picker modal for selecting/uploading songs.
 */
export const RoomMusicHubCard = memo(function RoomMusicHubCard({
  music,
  onOpenPicker,
  onAdjustVolume,
  onStopMusic,
}: RoomMusicHubCardProps) {
  const track = music?.track ?? null
  const volumePct = Math.round((music?.volume ?? 0.35) * 100)

  return (
    <div className="mb-3 rounded-2xl border border-pink-300/25 bg-pink-500/10 p-3">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-pink-400 to-violet-500 text-white shadow-sm">
            <Music2 className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-surface">
              {track ? track.title : 'Room Music'}
            </p>
            <p className="truncate text-[10.5px] text-surface/65">
              {track ? track.artist || 'Playing in background' : 'Play background music for room'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPicker}
          className="shrink-0 rounded-full border border-pink-300/40 bg-pink-400/20 px-3 py-1 text-[11px] font-bold text-pink-100 transition hover:bg-pink-400/30 active:scale-95"
        >
          {track ? 'Change' : 'Choose'}
        </button>
      </div>

      {track && (
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <span className="text-[10.5px] font-bold text-surface/70">Volume</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAdjustVolume(-0.15)}
              aria-label="Lower music volume"
              className="grid size-7 place-items-center rounded-full bg-white/12 text-white transition hover:bg-white/20 active:scale-95"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[36px] text-center text-[11px] font-black text-amber-200 tabular-nums">
              {volumePct}%
            </span>
            <button
              type="button"
              onClick={() => onAdjustVolume(0.15)}
              aria-label="Raise music volume"
              className="grid size-7 place-items-center rounded-full bg-white/12 text-white transition hover:bg-white/20 active:scale-95"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onStopMusic}
              aria-label="Stop room music"
              className="ml-1 inline-flex h-7 items-center gap-1 rounded-full border border-rose-300/35 bg-rose-500/20 px-2.5 text-[10px] font-bold text-rose-200 transition hover:bg-rose-500/30 active:scale-95"
            >
              <Square className="size-2.5 fill-current" aria-hidden="true" />
              Stop
            </button>
          </div>
        </div>
      )}
    </div>
  )
})
