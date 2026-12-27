'use client'

import { CalendarClock, Check, ImageIcon, Loader2, X } from 'lucide-react'
import { type ChangeEvent, memo, useRef, useState } from 'react'

import {
  formatEventWindowIst,
  parseIstDateTimeInput,
  toIstDateTimeInputs,
} from '@/lib/date-time'
import {
  type RoomEventSummary,
  createRoomEvent,
  resolveRoomEventImageUrl,
  uploadRoomEventImage,
} from '@/lib/rooms-client'
import { cn } from '@/lib/utils'

const PRESET_TAGS = ['LIVE', 'PARTY', 'PK', 'COMMUNITY', 'LIVE PARTY', 'PK COMMUNITY'] as const

const START_PRESETS = [
  { id: 'now', label: 'Start Now' },
  { id: '30m', label: 'In 30m' },
  { id: '1h', label: 'In 1h' },
  { id: 'tonight', label: 'Tonight 8 PM' },
  { id: 'tomorrow', label: 'Tomorrow 8 PM' },
] as const

const DURATION_PRESETS = [
  { min: 30, label: '30m' },
  { min: 60, label: '1h' },
  { min: 120, label: '2h' },
  { min: 180, label: '3h' },
] as const

type StartPresetId = (typeof START_PRESETS)[number]['id'] | 'custom'

export const RoomEventCreateForm = memo(function RoomEventCreateForm({
  roomCode,
  onCreated,
  onCancel,
}: {
  roomCode: string
  onCreated: (created: RoomEventSummary) => void
  onCancel: () => void
}) {
  const initialStart = new Date(Date.now() + 60 * 60 * 1000)
  const initialEnd = new Date(initialStart.getTime() + 60 * 60_000)
  const initialStartInputs = toIstDateTimeInputs(initialStart)
  const initialEndInputs = toIstDateTimeInputs(initialEnd)

  const [evtTitle, setEvtTitle] = useState('')
  const [evtSubtitle, setEvtSubtitle] = useState('')
  const [evtTag, setEvtTag] = useState('LIVE')
  const [isCustomTagOpen, setIsCustomTagOpen] = useState(false)
  const [customTagInput, setCustomTagInput] = useState('')
  const [evtStartPreset, setEvtStartPreset] = useState<StartPresetId>('1h')
  const [evtStartsAtIso, setEvtStartsAtIso] = useState(() => initialStart.toISOString())
  const [evtEndsAtIso, setEvtEndsAtIso] = useState(() => initialEnd.toISOString())
  const [evtDurationMin, setEvtDurationMin] = useState<number>(60)
  const [isCustomTimeOpen, setIsCustomTimeOpen] = useState(false)
  const [draftStartDate, setDraftStartDate] = useState(initialStartInputs.date)
  const [draftStartTime, setDraftStartTime] = useState(initialStartInputs.time)
  const [draftEndDate, setDraftEndDate] = useState(initialEndInputs.date)
  const [draftEndTime, setDraftEndTime] = useState(initialEndInputs.time)
  const [evtSaving, setEvtSaving] = useState(false)
  const [evtError, setEvtError] = useState<string | null>(null)
  const [evtImageUrl, setEvtImageUrl] = useState<string | null>(null)
  const [evtImageUploading, setEvtImageUploading] = useState(false)
  const evtImageInputRef = useRef<HTMLInputElement>(null)

  const applyEventSchedule = (start: Date, durationMin: number) => {
    const end = new Date(start.getTime() + durationMin * 60_000)
    const s = toIstDateTimeInputs(start)
    const e = toIstDateTimeInputs(end)
    setEvtStartsAtIso(start.toISOString())
    setEvtEndsAtIso(end.toISOString())
    setDraftStartDate(s.date)
    setDraftStartTime(s.time)
    setDraftEndDate(e.date)
    setDraftEndTime(e.time)
    setEvtDurationMin(durationMin)
    setEvtError(null)
  }

  const applyStartPreset = (preset: (typeof START_PRESETS)[number]['id']) => {
    const now = new Date()
    let start: Date
    if (preset === 'now') {
      start = now
    } else if (preset === '30m') {
      start = new Date(now.getTime() + 30 * 60_000)
    } else if (preset === '1h') {
      start = new Date(now.getTime() + 60 * 60_000)
    } else if (preset === 'tonight') {
      const todayIst = toIstDateTimeInputs(now).date
      const tonightMs = parseIstDateTimeInput(todayIst, '20:00')
      start =
        !Number.isNaN(tonightMs) && tonightMs > now.getTime()
          ? new Date(tonightMs)
          : new Date(now.getTime() + 60 * 60_000)
    } else {
      const tomorrowIst = toIstDateTimeInputs(new Date(now.getTime() + 24 * 60 * 60_000)).date
      const tomorrowMs = parseIstDateTimeInput(tomorrowIst, '20:00')
      start = !Number.isNaN(tomorrowMs) ? new Date(tomorrowMs) : new Date(now.getTime() + 24 * 60 * 60_000)
    }
    applyEventSchedule(start, evtDurationMin)
    setEvtStartPreset(preset)
    setIsCustomTimeOpen(false)
  }

  const applyDurationPreset = (minutes: number) => {
    const start = evtStartsAtIso ? new Date(evtStartsAtIso) : new Date()
    applyEventSchedule(start, minutes)
  }

  const confirmCustomDateTime = () => {
    if (!draftStartDate || !draftStartTime || !draftEndDate || !draftEndTime) {
      setEvtError('Please select both start and end date & time.')
      return
    }
    const startMs = parseIstDateTimeInput(draftStartDate, draftStartTime)
    const endMs = parseIstDateTimeInput(draftEndDate, draftEndTime)
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      setEvtError('Invalid date or time selected.')
      return
    }
    if (endMs <= startMs) {
      setEvtError('End time must be after start time.')
      return
    }
    setEvtStartsAtIso(new Date(startMs).toISOString())
    setEvtEndsAtIso(new Date(endMs).toISOString())
    setEvtDurationMin(Math.round((endMs - startMs) / 60_000))
    setEvtStartPreset('custom')
    setEvtError(null)
    setIsCustomTimeOpen(false)
  }

  const handleEventImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setEvtError('Event photo must be 5 MB or smaller.')
      return
    }
    setEvtImageUploading(true)
    setEvtError(null)
    try {
      const url = await uploadRoomEventImage(roomCode, file)
      setEvtImageUrl(url)
    } catch (err) {
      setEvtError(err instanceof Error ? err.message : 'Could not upload event photo.')
    } finally {
      setEvtImageUploading(false)
    }
  }

  const handleCreateEventSubmit = async () => {
    if (evtSaving) return
    if (!evtTitle.trim()) {
      setEvtError('Event title is required.')
      return
    }
    if (!evtStartsAtIso || !evtEndsAtIso) {
      setEvtError('Start and end times are required.')
      return
    }
    if (Date.parse(evtEndsAtIso) <= Date.parse(evtStartsAtIso)) {
      setEvtError('End time must be after start time.')
      return
    }

    setEvtSaving(true)
    setEvtError(null)
    try {
      const finalTag =
        isCustomTagOpen && customTagInput.trim()
          ? customTagInput.trim().slice(0, 24).toUpperCase()
          : evtTag

      const created = await createRoomEvent(roomCode, {
        title: evtTitle.trim(),
        subtitle: evtSubtitle.trim() || undefined,
        imageUrl: evtImageUrl || undefined,
        tag: finalTag,
        startsAt: evtStartsAtIso,
        endsAt: evtEndsAtIso,
      })
      onCreated(created)
    } catch (err) {
      setEvtError(err instanceof Error ? err.message : 'Could not create event.')
    } finally {
      setEvtSaving(false)
    }
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-fuchsia-300/35 bg-white/[0.06] p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-black tracking-wide text-amber-200 uppercase">
          Schedule Event
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-[11px] font-semibold text-surface/65 hover:text-surface"
        >
          Cancel
        </button>
      </div>

      {evtError && (
        <p className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-200">
          {evtError}
        </p>
      )}

      <input
        type="text"
        maxLength={80}
        value={evtTitle}
        onChange={(e) => setEvtTitle(e.target.value)}
        placeholder="Event title (e.g. Friday PK Night)"
        className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
      />

      <textarea
        rows={2}
        maxLength={240}
        value={evtSubtitle}
        onChange={(e) => setEvtSubtitle(e.target.value)}
        placeholder="Details (optional)"
        className="w-full resize-none rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setEvtTag(t)
                  setIsCustomTagOpen(false)
                }}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[10px] font-black uppercase transition',
                  evtTag === t && !isCustomTagOpen
                    ? 'bg-fuchsia-500 text-white shadow-xs'
                    : 'border border-white/15 bg-white/[0.05] text-surface/70 hover:text-white',
                )}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsCustomTagOpen((prev) => !prev)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-black uppercase transition',
                isCustomTagOpen || !PRESET_TAGS.includes(evtTag as (typeof PRESET_TAGS)[number])
                  ? 'bg-fuchsia-500 text-white shadow-xs'
                  : 'border border-dashed border-white/25 bg-white/[0.04] text-surface/80 hover:border-fuchsia-400',
              )}
            >
              + Custom
            </button>
          </div>

          <input
            ref={evtImageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => void handleEventImageChange(e)}
            className="hidden"
          />

          {evtImageUrl ? (
            <div className="relative flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] p-1 pr-2">
              <img
                src={resolveRoomEventImageUrl(evtImageUrl) || ''}
                alt="Event preview"
                className="size-8 rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() => setEvtImageUrl(null)}
                aria-label="Remove event photo"
                className="grid size-5 place-items-center rounded-full bg-black/50 text-white hover:bg-rose-500"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={evtImageUploading}
              onClick={() => evtImageInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-surface/80 transition hover:border-violet-400 hover:text-white disabled:opacity-50"
            >
              {evtImageUploading ? (
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              ) : (
                <ImageIcon className="size-3" aria-hidden="true" />
              )}
              {evtImageUploading ? 'Uploading...' : 'Photo (Optional)'}
            </button>
          )}
        </div>

        {isCustomTagOpen && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              maxLength={24}
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
              placeholder="Type custom tag (e.g. Singing Night)"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs text-surface outline-none focus:border-fuchsia-400"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = customTagInput.trim().slice(0, 24)
                if (trimmed) {
                  setEvtTag(trimmed.toUpperCase())
                  setIsCustomTagOpen(false)
                }
              }}
              className="rounded-xl bg-fuchsia-500 px-3 py-1.5 text-[11px] font-extrabold text-white"
            >
              Set Tag
            </button>
          </div>
        )}
      </div>

      {/* Quick Start Time & Duration Selection */}
      <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold tracking-wide text-surface/75 uppercase">
            When (IST)
          </span>
          <button
            type="button"
            onClick={() => setIsCustomTimeOpen((prev) => !prev)}
            className="text-[10px] font-bold text-fuchsia-300 hover:underline"
          >
            {isCustomTimeOpen ? 'Hide custom picker' : 'Custom date & time'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {START_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyStartPreset(p.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-bold transition active:scale-95',
                evtStartPreset === p.id
                  ? 'bg-fuchsia-500 text-white shadow-xs'
                  : 'border border-white/15 bg-white/[0.06] text-surface/85 hover:border-violet-400 hover:bg-violet-500/20',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-bold text-surface/60">Duration:</span>
          {DURATION_PRESETS.map((d) => (
            <button
              key={d.min}
              type="button"
              onClick={() => applyDurationPreset(d.min)}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[10px] font-extrabold transition',
                evtDurationMin === d.min
                  ? 'bg-violet-500 text-white'
                  : 'border border-white/15 bg-white/[0.05] text-surface/75',
              )}
            >
              {d.label}
            </button>
          ))}
        </div>

        {evtStartsAtIso && evtEndsAtIso && (
          <div className="flex items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
              {formatEventWindowIst(evtStartsAtIso, evtEndsAtIso)}
            </span>
            <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
          </div>
        )}

        {isCustomTimeOpen && (
          <div className="space-y-2 border-t border-white/10 pt-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] font-bold text-surface/70">Start Date</span>
                <input
                  type="date"
                  value={draftStartDate}
                  onChange={(e) => setDraftStartDate(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg border border-white/15 bg-white/[0.07] px-2 py-1.5 text-[11px] text-surface outline-none focus:border-violet-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-bold text-surface/70">Start Time</span>
                <input
                  type="time"
                  value={draftStartTime}
                  onChange={(e) => setDraftStartTime(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg border border-white/15 bg-white/[0.07] px-2 py-1.5 text-[11px] text-surface outline-none focus:border-violet-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-bold text-surface/70">End Date</span>
                <input
                  type="date"
                  value={draftEndDate}
                  onChange={(e) => setDraftEndDate(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg border border-white/15 bg-white/[0.07] px-2 py-1.5 text-[11px] text-surface outline-none focus:border-violet-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-bold text-surface/70">End Time</span>
                <input
                  type="time"
                  value={draftEndTime}
                  onChange={(e) => setDraftEndTime(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg border border-white/15 bg-white/[0.07] px-2 py-1.5 text-[11px] text-surface outline-none focus:border-violet-400"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={confirmCustomDateTime}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300/40 bg-emerald-500/20 py-1.5 text-[11px] font-extrabold text-emerald-100 transition hover:bg-emerald-500/30 active:scale-[0.98]"
            >
              <Check className="size-3.5" aria-hidden="true" />
              Confirm &amp; Set Time
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={evtSaving}
        onClick={() => void handleCreateEventSubmit()}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 py-2.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
      >
        {evtSaving && <Loader2 className="size-3.5 animate-spin" />}
        {evtSaving ? 'Publishing...' : 'Publish Event'}
      </button>
    </div>
  )
})
