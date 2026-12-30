'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  Disc3,
  Globe,
  Loader2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { PLATFORM_MUSIC_TRACKS } from '@/Data/profile-music-tracks'
import { formatSeconds, trimAudioFileToMaxSeconds } from '@/lib/audio-trimmer'
import {
  type OChatProfileMusic,
  removeProfileMusic,
  saveProfileMusic,
  searchProfileMusic,
  uploadProfileMusic,
} from '@/lib/auth-client'
import { cn } from '@/lib/utils'

const MOOD_CHIPS = [
  { label: 'Romantic', query: 'romantic bollywood' },
  { label: 'Lo-Fi', query: 'lofi chill beats' },
  { label: 'Bollywood', query: 'arijit singh' },
  { label: 'Punjabi', query: 'diljit dosanjh' },
  { label: 'Pop', query: 'the weeknd' },
  { label: 'Midnight', query: 'midnight chill' },
]

const MAX_AUDIO_BYTES = 15 * 1024 * 1024 // Allow picking up to 15 MB song locally, then auto-trim to 20s (~880 KB)
const MAX_CLIP_SECONDS = 20

type PickerTab = 'platform' | 'upload' | 'online'

type ProfileMusicPlayerProps = {
  music: OChatProfileMusic | null
  isOwner?: boolean
  onMusicChange: (music: OChatProfileMusic | null) => void
  /** Optional controlled open state to reuse the existing picker modal inside rooms */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** When provided, selecting/removing returns the track without mutating user profile music */
  onSelectOnly?: (track: OChatProfileMusic | null) => void
  /** When true, hides the profile vinyl card and renders only the picker modal */
  hideCard?: boolean
}

export function ProfileMusicPlayer({
  music,
  isOwner = true,
  onMusicChange,
  open,
  onOpenChange,
  onSelectOnly,
  hideCard = false,
}: ProfileMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const audioFileInputRef = useRef<HTMLInputElement | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)

  // Picker modal state (supports both uncontrolled profile mode & controlled room mode)
  const [internalPickerOpen, setInternalPickerOpen] = useState(false)
  const isPickerControlled = typeof open === 'boolean'
  const isPickerOpen = isPickerControlled ? open : internalPickerOpen
  const setIsPickerOpen = (next: boolean) => {
    if (!isPickerControlled) setInternalPickerOpen(next)
    onOpenChange?.(next)
  }
  const [activeTab, setActiveTab] = useState<PickerTab>('platform')
  const [query, setQuery] = useState('')
  const [activeMood, setActiveMood] = useState<string>('Romantic')
  const [onlineResults, setOnlineResults] = useState<OChatProfileMusic[]>([])
  const [searching, setSearching] = useState(false)
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const [pickerError, setPickerError] = useState<string | null>(null)

  // Custom upload & 20s trim state
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)
  const [audioDuration, setAudioDuration] = useState<number>(0)
  const [trimStart, setTrimStart] = useState<number>(0)
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadArtist, setUploadArtist] = useState('')
  const [uploadStage, setUploadStage] = useState<'idle' | 'trimming' | 'uploading'>('idle')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Lock background page scroll while bottom sheet is open
  useEffect(() => {
    if (!isPickerOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isPickerOpen])

  // Stop main player whenever track changes
  useEffect(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    setIsPlaying(false)
  }, [music?.previewUrl])

  // Clean up object URL & audio elements on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause()
      previewAudioRef.current?.pause()
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    }
  }, [localPreviewUrl])

  // Debounced online search only when Online tab is active
  useEffect(() => {
    if (!isPickerOpen || activeTab !== 'online') return
    const term = query.trim() || MOOD_CHIPS.find((m) => m.label === activeMood)?.query || 'romantic bollywood'
    let cancelled = false

    const timer = window.setTimeout(async () => {
      setSearching(true)
      setPickerError(null)
      try {
        const tracks = await searchProfileMusic(term)
        if (!cancelled) {
          setOnlineResults(tracks)
        }
      } catch (err) {
        if (!cancelled) {
          setPickerError(err instanceof Error ? err.message : 'Could not search online songs')
        }
      } finally {
        if (!cancelled) {
          setSearching(false)
        }
      }
    }, query.trim() ? 350 : 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isPickerOpen, activeTab, query, activeMood])

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause()
      previewAudioRef.current.currentTime = 0
    }
    setPreviewingId(null)
  }

  const toggleMainPlayback = async () => {
    if (!music?.previewUrl) return
    stopPreviewAudio()

    if (!audioRef.current) {
      const audio = new Audio(music.previewUrl)
      audio.addEventListener('timeupdate', () => {
        if (audio.currentTime >= MAX_CLIP_SECONDS) {
          audio.pause()
          audio.currentTime = 0
          setIsPlaying(false)
        }
      })
      audio.addEventListener('ended', () => {
        setIsPlaying(false)
      })
      audioRef.current = audio
    } else if (audioRef.current.src !== new URL(music.previewUrl, window.location.origin).href) {
      audioRef.current.src = music.previewUrl
    }

    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      try {
        await audioRef.current.play()
        setIsPlaying(true)
      } catch {
        setIsPlaying(false)
      }
    }
  }

  const toggleTrackPreview = async (trackId: string, previewUrl: string, startSec = 0, maxSec = MAX_CLIP_SECONDS) => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    }

    if (previewingId === trackId) {
      stopPreviewAudio()
      return
    }

    if (!previewAudioRef.current) {
      const audio = new Audio()
      audio.addEventListener('ended', () => setPreviewingId(null))
      previewAudioRef.current = audio
    }

    const audio = previewAudioRef.current
    audio.ontimeupdate = () => {
      if (audio.currentTime >= startSec + maxSec) {
        audio.pause()
        setPreviewingId(null)
      }
    }
    audio.src = previewUrl
    try {
      await audio.play()
      if (startSec > 0) {
        audio.currentTime = startSec
      }
      setPreviewingId(trackId)
    } catch {
      setPreviewingId(null)
    }
  }

  const handleSelectTrack = async (track: OChatProfileMusic) => {
    stopPreviewAudio()
    setSavingTrackId(track.trackId)
    setPickerError(null)
    try {
      if (onSelectOnly) {
        onSelectOnly(track)
        onMusicChange(track)
        setIsPickerOpen(false)
        return
      }
      const saved = await saveProfileMusic(track)
      onMusicChange(saved)
      setIsPickerOpen(false)
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Could not save profile song')
    } finally {
      setSavingTrackId(null)
    }
  }

  const handleAudioFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!file.type.startsWith('audio/')) {
      setPickerError('Please select an audio file (MP3, M4A, WAV, OGG, or WebM).')
      return
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setPickerError('Audio file must be 15 MB or smaller.')
      return
    }

    stopPreviewAudio()
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)

    const objUrl = URL.createObjectURL(file)
    setSelectedFile(file)
    setLocalPreviewUrl(objUrl)
    setAudioDuration(0)
    setTrimStart(0)
    setUploadTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'My Track')
    setUploadArtist((prev) => prev || 'My Upload')
    setPickerError(null)

    // Probe audio duration so we can show the 20s trim slider for longer songs
    const probe = new Audio(objUrl)
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setAudioDuration(probe.duration)
      }
    })
  }

  const handleUploadSubmit = async () => {
    if (!selectedFile) {
      setPickerError('Please choose an audio file first.')
      return
    }
    stopPreviewAudio()
    setPickerError(null)

    try {
      let fileToUpload = selectedFile
      const needsTrim = audioDuration > MAX_CLIP_SECONDS || selectedFile.size > 7.5 * 1024 * 1024

      if (needsTrim) {
        setUploadStage('trimming')
        const trimmed = await trimAudioFileToMaxSeconds(selectedFile, trimStart, MAX_CLIP_SECONDS)
        fileToUpload = trimmed.file
      }

      setUploadStage('uploading')
      const saved = await uploadProfileMusic(fileToUpload, {
        title: uploadTitle.trim() || undefined,
        artist: uploadArtist.trim() || undefined,
      })
      onSelectOnly?.(saved)
      onMusicChange(saved)
      setSelectedFile(null)
      setAudioDuration(0)
      setTrimStart(0)
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl)
        setLocalPreviewUrl(null)
      }
      setIsPickerOpen(false)
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Could not upload audio file')
    } finally {
      setUploadStage('idle')
    }
  }

  const handleRemoveSong = async () => {
    stopPreviewAudio()
    setRemoving(true)
    setPickerError(null)
    try {
      if (onSelectOnly) {
        onSelectOnly(null)
        onMusicChange(null)
        setIsPickerOpen(false)
        return
      }
      await removeProfileMusic()
      onMusicChange(null)
      setIsPickerOpen(false)
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Could not remove song')
    } finally {
      setRemoving(false)
    }
  }

  const openPicker = () => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    }
    setPickerError(null)
    setIsPickerOpen(true)
  }

  const closePicker = () => {
    stopPreviewAudio()
    setIsPickerOpen(false)
  }

  return (
    <>
      <input
        ref={audioFileInputRef}
        type="file"
        accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,audio/webm,audio/aac"
        onChange={handleAudioFileSelected}
        className="hidden"
      />

      {!hideCard && (music ? (
        <div className="relative inline-flex items-center">
          {/* Compact Spinning Vinyl Disc */}
          <button
            type="button"
            onClick={toggleMainPlayback}
            aria-label={isPlaying ? `Pause ${music.title}` : `Play ${music.title}`}
            title={`${music.title} — ${music.artist}`}
            className={cn(
              'group relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-night-deep/80 shadow-lg transition-transform active:scale-95',
              isPlaying
                ? 'border-rose-300 shadow-[0_0_16px_rgba(244,114,182,0.55)]'
                : 'border-white/40',
            )}
          >
            <img
              src={music.coverUrl}
              alt={music.title}
              className={cn(
                'h-full w-full object-cover',
                isPlaying && 'animate-[spin_6s_linear_infinite]',
              )}
            />
            <span className="absolute inset-0 grid place-items-center bg-night-deep/35 transition-colors group-hover:bg-night-deep/50">
              {isPlaying ? (
                <Pause className="size-4 fill-white text-white drop-shadow" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 size-4 fill-white text-white drop-shadow" aria-hidden="true" />
              )}
            </span>
          </button>

          {/* Compact Owner Edit Badge */}
          {isOwner && (
            <button
              type="button"
              onClick={openPicker}
              aria-label="Change profile song"
              title="Change song"
              className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full border border-white/35 bg-night-deep/90 text-white shadow-md transition-transform hover:scale-105 active:scale-90"
            >
              <Pencil className="size-2.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : isOwner ? (
        <button
          type="button"
          onClick={openPicker}
          className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-night-deep/65 py-1.5 pr-3 pl-2 text-xs font-bold text-white shadow-card backdrop-blur-md transition-transform hover:bg-night-deep/80 active:scale-95"
        >
          <span className="grid size-6 place-items-center rounded-full bg-linear-to-br from-lavender to-rose-500 text-white">
            <Music2 className="size-3.5" aria-hidden="true" />
          </span>
          <span>Add Profile Song</span>
          <Plus className="size-3.5 text-white/80" aria-hidden="true" />
        </button>
      ) : null)}

      {/* Profile Song Picker Bottom-Up Animated Drawer (Portaled above Bottom Nav) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {isPickerOpen && (
              <motion.div
                key="music-picker-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Choose Profile Song"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 backdrop-blur-xs"
                onClick={closePicker}
              >
                <motion.div
                  key="music-picker-sheet"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-x border-line bg-surface shadow-lavender"
                >
                  {/* Grab Handle */}
                  <div className="flex justify-center pt-2.5 pb-1">
                    <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
                  </div>

                  {/* Fixed Header + Tabs */}
                  <div className="shrink-0 px-4 pt-1 pb-3 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 place-items-center rounded-full bg-lavender/15 text-lavender">
                          <Disc3 className="size-4.5" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="font-serif text-lg font-semibold leading-tight text-ink">Profile Song</h2>
                          <p className="text-[11px] text-ink-soft">
                            Choose a platform track, upload audio, or search
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={closePicker}
                        aria-label="Close music picker"
                        className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
                      >
                        <X className="size-4" />
                      </button>
                    </div>

                    {/* Current Song Banner */}
                    {music && (
                      <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-lavender/30 bg-lavender/8 p-2.5">
                        <img
                          src={music.coverUrl}
                          alt={music.title}
                          className="size-10 shrink-0 rounded-xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-ink">{music.title}</p>
                          <p className="truncate text-[10px] font-medium text-ink-soft">{music.artist}</p>
                        </div>
                        <button
                          type="button"
                          disabled={removing}
                          onClick={handleRemoveSong}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {removing ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                          Remove
                        </button>
                      </div>
                    )}

                    {/* Mode Tabs: Platform | Upload | Online */}
                    <div
                      role="tablist"
                      aria-label="Music source"
                      className="mt-3 grid grid-cols-3 rounded-full border border-line bg-canvas p-1"
                    >
                      {(
                        [
                          { id: 'platform', label: 'Platform', icon: Sparkles },
                          { id: 'upload', label: 'Upload', icon: Upload },
                          { id: 'online', label: 'Online', icon: Globe },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon
                        const selected = activeTab === tab.id
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => {
                              stopPreviewAudio()
                              setPickerError(null)
                              setActiveTab(tab.id)
                            }}
                            className={cn(
                              'inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[11px] font-bold transition-all',
                              selected ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft hover:text-ink',
                            )}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                            {tab.label}
                          </button>
                        )
                      })}
                    </div>

                    {pickerError && (
                      <p
                        role="alert"
                        className="mt-2.5 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                      >
                        {pickerError}
                      </p>
                    )}
                  </div>

                  {/* Scrollable Body Area */}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-5">
                    <AnimatePresence mode="wait">
                      {/* TAB 1: Platform Curated Tracks */}
                      {activeTab === 'platform' && (
                        <motion.ul
                          key="tab-platform"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18 }}
                          className="flex flex-col gap-2"
                        >
                          {PLATFORM_MUSIC_TRACKS.map((track) => {
                            const isCurrent = music?.trackId === track.trackId
                            const isPreviewing = previewingId === track.trackId
                            const isSaving = savingTrackId === track.trackId

                            return (
                              <li
                                key={track.trackId}
                                className={cn(
                                  'flex items-center gap-2.5 rounded-2xl border p-2 transition-colors',
                                  isCurrent
                                    ? 'border-lavender/50 bg-lavender/8'
                                    : 'border-line bg-canvas/60 hover:bg-canvas',
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleTrackPreview(track.trackId, track.previewUrl)}
                                  aria-label={isPreviewing ? `Pause ${track.title}` : `Preview ${track.title}`}
                                  className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-night-deep"
                                >
                                  <img
                                    src={track.coverUrl}
                                    alt={track.title}
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute inset-0 grid place-items-center bg-night-deep/40 text-white">
                                    {isPreviewing ? (
                                      <Pause className="size-4 fill-white" aria-hidden="true" />
                                    ) : (
                                      <Play className="ml-0.5 size-4 fill-white" aria-hidden="true" />
                                    )}
                                  </span>
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <p className="truncate text-xs font-extrabold text-ink">{track.title}</p>
                                    <span className="shrink-0 rounded-full bg-lavender-light/45 px-1.5 py-0.2 text-[9px] font-bold text-plum-text">
                                      {track.mood}
                                    </span>
                                  </div>
                                  <p className="truncate text-[11px] font-medium text-ink-soft">
                                    {track.artist} · {track.duration}s
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  disabled={isSaving || isCurrent}
                                  onClick={() =>
                                    handleSelectTrack({
                                      trackId: track.trackId,
                                      title: track.title,
                                      artist: track.artist,
                                      coverUrl: track.coverUrl,
                                      previewUrl: track.previewUrl,
                                      duration: track.duration,
                                    })
                                  }
                                  className={cn(
                                    'inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform active:scale-95 disabled:opacity-60',
                                    isCurrent
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-brand-primary text-white shadow-xs',
                                  )}
                                >
                                  {isSaving ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : isCurrent ? (
                                    <>
                                      <Check className="size-3 stroke-[3]" />
                                      Set
                                    </>
                                  ) : (
                                    'Select'
                                  )}
                                </button>
                              </li>
                            )
                          })}
                        </motion.ul>
                      )}

                      {/* TAB 2: Upload Custom Audio */}
                      {activeTab === 'upload' && (
                        <motion.div
                          key="tab-upload"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18 }}
                          className="flex flex-col gap-3 pb-2"
                        >
                          {!selectedFile ? (
                            <button
                              type="button"
                              onClick={() => audioFileInputRef.current?.click()}
                              className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-lavender/50 bg-lavender/6 px-4 py-7 text-center transition-colors hover:bg-lavender/12 active:scale-[0.99]"
                            >
                              <span className="grid size-11 place-items-center rounded-full bg-lavender text-white shadow-xs">
                                <Upload className="size-5" aria-hidden="true" />
                              </span>
                              <span className="text-xs font-extrabold text-ink">Choose an audio file</span>
                              <span className="text-[11px] text-ink-soft">
                                MP3, M4A, WAV, OGG or WebM · Auto-trimmed to 20s max
                              </span>
                            </button>
                          ) : (
                            <>
                              <div className="flex items-center gap-2.5 rounded-2xl border border-lavender/40 bg-canvas p-2.5">
                                {localPreviewUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleTrackPreview(
                                        'local-upload-preview',
                                        localPreviewUrl,
                                        trimStart,
                                        MAX_CLIP_SECONDS,
                                      )
                                    }
                                    aria-label={
                                      previewingId === 'local-upload-preview' ? 'Pause preview' : 'Preview 20s clip'
                                    }
                                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-lavender text-white"
                                  >
                                    {previewingId === 'local-upload-preview' ? (
                                      <Pause className="size-4 fill-white" />
                                    ) : (
                                      <Play className="ml-0.5 size-4 fill-white" />
                                    )}
                                  </button>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-bold text-ink">{selectedFile.name}</p>
                                  <p className="text-[10px] text-ink-soft">
                                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                                    {audioDuration > 0 ? ` · ${formatSeconds(audioDuration)} total` : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => audioFileInputRef.current?.click()}
                                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-bold text-plum-text"
                                >
                                  Change
                                </button>
                              </div>

                              {/* 20-Second Trim Slider for longer songs */}
                              {audioDuration > MAX_CLIP_SECONDS && (
                                <div className="rounded-2xl border border-lavender/35 bg-lavender/6 p-3">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-ink">
                                    <span className="inline-flex items-center gap-1.5 text-plum-text">
                                      <Scissors className="size-3.5 text-lavender" aria-hidden="true" />
                                      Trim 20s Highlight
                                    </span>
                                    <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-extrabold text-ink tabular-nums">
                                      {formatSeconds(trimStart)} – {formatSeconds(Math.min(audioDuration, trimStart + MAX_CLIP_SECONDS))}
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={0}
                                    max={Math.max(0, Math.floor(audioDuration - MAX_CLIP_SECONDS))}
                                    step={1}
                                    value={trimStart}
                                    onChange={(e) => {
                                      stopPreviewAudio()
                                      setTrimStart(Number(e.target.value))
                                    }}
                                    aria-label="Choose 20-second clip start time"
                                    className="mt-2 w-full accent-lavender"
                                  />
                                  <p className="mt-1 text-[10px] text-ink-soft">
                                    Long tracks are automatically trimmed to 20 seconds max. Tap play above to preview your clip.
                                  </p>
                                </div>
                              )}

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                                  Track Title
                                  <input
                                    type="text"
                                    maxLength={80}
                                    value={uploadTitle}
                                    onChange={(e) => setUploadTitle(e.target.value)}
                                    placeholder="e.g. Midnight Vibe"
                                    className="rounded-2xl border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink focus:border-lavender focus:outline-none"
                                  />
                                </label>
                                <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                                  Artist / Vibe
                                  <input
                                    type="text"
                                    maxLength={80}
                                    value={uploadArtist}
                                    onChange={(e) => setUploadArtist(e.target.value)}
                                    placeholder="e.g. My Mix"
                                    className="rounded-2xl border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink focus:border-lavender focus:outline-none"
                                  />
                                </label>
                              </div>

                              <button
                                type="button"
                                disabled={uploadStage !== 'idle'}
                                onClick={handleUploadSubmit}
                                className="bg-brand-primary flex w-full items-center justify-center gap-2 rounded-full py-3 text-xs font-bold text-white shadow-card transition-transform active:scale-[0.98] disabled:opacity-60"
                              >
                                {uploadStage === 'trimming' ? (
                                  <>
                                    <Loader2 className="size-4 animate-spin" />
                                    Trimming to 20s...
                                  </>
                                ) : uploadStage === 'uploading' ? (
                                  <>
                                    <Loader2 className="size-4 animate-spin" />
                                    Uploading Track...
                                  </>
                                ) : (
                                  <>
                                    <Upload className="size-4" />
                                    {audioDuration > MAX_CLIP_SECONDS
                                      ? 'Trim (20s) & Set Profile Song'
                                      : 'Upload & Set Profile Song'}
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </motion.div>
                      )}

                      {/* TAB 3: Online Song Search */}
                      {activeTab === 'online' && (
                        <motion.div
                          key="tab-online"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18 }}
                          className="flex flex-col"
                        >
                          <div className="relative">
                            <Search
                              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-soft"
                              aria-hidden="true"
                            />
                            <input
                              type="search"
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              placeholder="Search songs, artists, or movies..."
                              className="w-full rounded-full border border-line bg-canvas py-2 pr-4 pl-9 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-lavender focus:outline-none"
                            />
                          </div>

                          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {MOOD_CHIPS.map((chip) => {
                              const selected = !query.trim() && activeMood === chip.label
                              return (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => {
                                    setQuery('')
                                    setActiveMood(chip.label)
                                  }}
                                  className={cn(
                                    'shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors',
                                    selected
                                      ? 'border-lavender bg-lavender text-white'
                                      : 'border-line bg-canvas text-ink hover:border-lavender/50',
                                  )}
                                >
                                  {chip.label}
                                </button>
                              )
                            })}
                          </div>

                          <div className="mt-2.5">
                            {searching ? (
                              <div className="flex flex-col items-center justify-center gap-2 py-10 text-ink-soft">
                                <Loader2 className="size-5 animate-spin text-lavender" />
                                <span className="text-xs font-semibold">Finding tracks...</span>
                              </div>
                            ) : onlineResults.length === 0 ? (
                              <p className="py-10 text-center text-xs font-medium text-ink-soft">
                                No songs found. Try another search or switch to Platform / Upload.
                              </p>
                            ) : (
                              <ul className="flex flex-col gap-2">
                                {onlineResults.map((track) => {
                                  const isCurrent = music?.trackId === track.trackId
                                  const isPreviewing = previewingId === track.trackId
                                  const isSaving = savingTrackId === track.trackId

                                  return (
                                    <li
                                      key={track.trackId}
                                      className={cn(
                                        'flex items-center gap-2.5 rounded-2xl border p-2 transition-colors',
                                        isCurrent
                                          ? 'border-lavender/50 bg-lavender/8'
                                          : 'border-line bg-canvas/60 hover:bg-canvas',
                                      )}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => toggleTrackPreview(track.trackId, track.previewUrl)}
                                        aria-label={
                                          isPreviewing ? `Pause preview of ${track.title}` : `Preview ${track.title}`
                                        }
                                        className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-night-deep"
                                      >
                                        <img
                                          src={track.coverUrl}
                                          alt={track.title}
                                          className="h-full w-full object-cover"
                                        />
                                        <span className="absolute inset-0 grid place-items-center bg-night-deep/40 text-white">
                                          {isPreviewing ? (
                                            <Pause className="size-4 fill-white" aria-hidden="true" />
                                          ) : (
                                            <Play className="ml-0.5 size-4 fill-white" aria-hidden="true" />
                                          )}
                                        </span>
                                      </button>

                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-xs font-extrabold text-ink">{track.title}</p>
                                        <p className="truncate text-[11px] font-medium text-ink-soft">
                                          {track.artist}
                                        </p>
                                      </div>

                                      <button
                                        type="button"
                                        disabled={isSaving || isCurrent}
                                        onClick={() => handleSelectTrack(track)}
                                        className={cn(
                                          'inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform active:scale-95 disabled:opacity-60',
                                          isCurrent
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-brand-primary text-white shadow-xs',
                                        )}
                                      >
                                        {isSaving ? (
                                          <Loader2 className="size-3 animate-spin" />
                                        ) : isCurrent ? (
                                          <>
                                            <Check className="size-3 stroke-[3]" />
                                            Set
                                          </>
                                        ) : (
                                          'Select'
                                        )}
                                      </button>
                                    </li>
                                  )
                                })}
                              </ul>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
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
