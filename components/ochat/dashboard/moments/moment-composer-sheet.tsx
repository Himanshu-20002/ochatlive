'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Eye,
  Film,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { type ChatSearchUser, searchChatUsers } from '@/lib/chat-client'
import {
  MOMENT_MEDIA_LIMITS,
  type MomentMediaKind,
  type MomentOrientation,
  type MomentVisibility,
  uploadMomentMedia,
} from '@/lib/moments-client'
import { cn } from '@/lib/utils'
import { getMomentAspectStyle, MomentMediaImage, MomentMediaVideo } from './moment-media'
import { useMoments } from './moments-provider'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

type ComposerMediaItem = {
  localId: string
  kind: MomentMediaKind
  previewUrl: string
  isBlobUrl: boolean
  file?: File
  mediaId?: string | null
  thumbnailUrl?: string | null
  width?: number | null
  height?: number | null
}

type MentionChip = {
  id: string
  name: string
  numericId?: number
}

function extractHashtags(rawTags: string, caption: string): string[] {
  const fromCaption = Array.from(caption.matchAll(/#([a-zA-Z0-9_]{2,30})/g)).map((m) => m[1])
  const fromField = rawTags
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter((t) => t.length >= 2 && t.length <= 30)
  return Array.from(new Set([...fromField, ...fromCaption])).slice(0, MOMENT_MEDIA_LIMITS.maxHashtags)
}

export function MomentComposerSheet() {
  const {
    isComposerOpen,
    editingMoment,
    closeComposer,
    publishMoment,
    updateMoment,
    showMomentToast,
  } = useMoments()

  const [mounted, setMounted] = useState(false)
  const [media, setMedia] = useState<ComposerMediaItem[]>([])
  const [caption, setCaption] = useState('')
  const [hashtagsInput, setHashtagsInput] = useState('')
  const [location, setLocation] = useState('')
  const [visibility, setVisibility] = useState<MomentVisibility>('PUBLIC')
  const [mediaOrientation, setMediaOrientation] = useState<MomentOrientation>('AUTO')
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 })
  const previewImgRef = useRef<HTMLImageElement>(null)
  const livePanRef = useRef({ x: 0, y: 0 })
  livePanRef.current = previewPan
  const dragStateRef = useRef<{
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    boxW: number
    boxH: number
  } | null>(null)
  const [mentions, setMentions] = useState<MentionChip[]>([])
  const [mentionQuery, setMentionQuery] = useState('')
  const [mentionResults, setMentionResults] = useState<ChatSearchUser[]>([])
  const [mentionSearching, setMentionSearching] = useState(false)
  const [isPreview, setIsPreview] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const imageInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const blobUrlsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    setMounted(true)
    return () => {
      for (const u of blobUrlsRef.current) URL.revokeObjectURL(u)
      blobUrlsRef.current.clear()
    }
  }, [])

  const revokeAllBlobs = () => {
    for (const u of blobUrlsRef.current) URL.revokeObjectURL(u)
    blobUrlsRef.current.clear()
  }

  useEffect(() => {
    if (!isComposerOpen) {
      uploadAbortRef.current?.abort()
      uploadAbortRef.current = null
      revokeAllBlobs()
      setIsSubmitting(false)
      setUploadProgress(null)
      setIsPreview(false)
      setErrorText(null)
      return
    }

    revokeAllBlobs()
    if (editingMoment) {
      setMedia(
        editingMoment.media.map((m, idx) => ({
          localId: m.mediaId || `existing-${idx}-${Date.now()}`,
          kind: m.kind,
          previewUrl: m.url,
          isBlobUrl: false,
          mediaId: m.mediaId ?? null,
          thumbnailUrl: m.thumbnailUrl ?? null,
          width: m.width ?? null,
          height: m.height ?? null,
        })),
      )
      setCaption(editingMoment.caption)
      setHashtagsInput(editingMoment.hashtags.join(', '))
      setLocation(editingMoment.location ?? '')
      setVisibility(editingMoment.visibility)
      setMediaOrientation(editingMoment.mediaOrientation ?? 'AUTO')
      setPreviewZoom(1)
      setPreviewPan({ x: 0, y: 0 })
      setMentions(
        (editingMoment.mentionedUserIds ?? []).map((id) => ({
          id,
          name: `User`,
        })),
      )
    } else {
      setMedia([])
      setCaption('')
      setHashtagsInput('')
      setLocation('')
      setVisibility('PUBLIC')
      setMediaOrientation('AUTO')
      setPreviewZoom(1)
      setPreviewPan({ x: 0, y: 0 })
      setMentions([])
    }
    setMentionQuery('')
    setMentionResults([])
    setErrorText(null)
    setIsPreview(false)
  }, [isComposerOpen, editingMoment])

  // Debounced user search for mentions
  useEffect(() => {
    const q = mentionQuery.trim()
    if (!q || !isComposerOpen) {
      setMentionResults([])
      return
    }
    let cancelled = false
    setMentionSearching(true)
    const timer = window.setTimeout(() => {
      void searchChatUsers(q)
        .then((users) => {
          if (!cancelled) setMentionResults(users.slice(0, 6))
        })
        .catch(() => {
          if (!cancelled) setMentionResults([])
        })
        .finally(() => {
          if (!cancelled) setMentionSearching(false)
        })
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [mentionQuery, isComposerOpen])

  const imageCount = media.filter((m) => m.kind === 'IMAGE').length
  const videoCount = media.filter((m) => m.kind === 'VIDEO').length

  const handleImageFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    setErrorText(null)
    const nextItems: ComposerMediaItem[] = []
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setErrorText('Supported image formats: JPEG, PNG, WebP, or AVIF.')
        continue
      }
      if (file.size > MOMENT_MEDIA_LIMITS.maxImageBytes) {
        setErrorText('Each image must be 5 MB or smaller.')
        continue
      }
      if (imageCount + nextItems.length >= MOMENT_MEDIA_LIMITS.maxImagesPerMoment) {
        setErrorText(`Maximum ${MOMENT_MEDIA_LIMITS.maxImagesPerMoment} images per Moment.`)
        break
      }
      if (media.length + nextItems.length >= MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment) {
        setErrorText(`Maximum ${MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment} media items per Moment.`)
        break
      }
      const url = URL.createObjectURL(file)
      blobUrlsRef.current.add(url)
      const localId = `local-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      nextItems.push({
        localId,
        kind: 'IMAGE',
        previewUrl: url,
        isBlobUrl: true,
        file,
      })

      // Probe natural dimensions so Composer can recommend the best orientation
      const probe = new window.Image()
      probe.onload = () => {
        if (!blobUrlsRef.current.has(url)) return
        setMedia((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? { ...item, width: probe.naturalWidth, height: probe.naturalHeight }
              : item,
          ),
        )
      }
      probe.src = url
    }
    if (nextItems.length > 0) {
      setMedia((prev) => [...prev, ...nextItems])
    }
  }

  const handleVideoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setErrorText(null)
    if (!ALLOWED_VIDEO_TYPES.has(file.type)) {
      setErrorText('Supported video formats: MP4, WebM, or MOV.')
      return
    }
    if (file.size > MOMENT_MEDIA_LIMITS.maxVideoBytes) {
      setErrorText('Video must be 20 MB or smaller.')
      return
    }
    if (videoCount >= MOMENT_MEDIA_LIMITS.maxVideosPerMoment) {
      setErrorText('Maximum 1 video per Moment.')
      return
    }
    if (media.length >= MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment) {
      setErrorText(`Maximum ${MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment} media items per Moment.`)
      return
    }

    const url = URL.createObjectURL(file)
    blobUrlsRef.current.add(url)
    setMedia((prev) => [
      ...prev,
      {
        localId: `local-vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'VIDEO',
        previewUrl: url,
        isBlobUrl: true,
        file,
      },
    ])
  }

  const removeMedia = (localId: string) => {
    setMedia((prev) => {
      const target = prev.find((item) => item.localId === localId)
      if (target?.isBlobUrl) {
        URL.revokeObjectURL(target.previewUrl)
        blobUrlsRef.current.delete(target.previewUrl)
      }
      return prev.filter((item) => item.localId !== localId)
    })
  }

  const moveMedia = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction
    if (nextIdx < 0 || nextIdx >= media.length) return
    setMedia((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(nextIdx, 0, item)
      return copy
    })
  }

  const addMention = (u: ChatSearchUser) => {
    if (mentions.some((m) => m.id === u.id)) return
    if (mentions.length >= MOMENT_MEDIA_LIMITS.maxMentions) {
      setErrorText(`Maximum ${MOMENT_MEDIA_LIMITS.maxMentions} mentions per Moment.`)
      return
    }
    setMentions((prev) => [...prev, { id: u.id, name: u.name, numericId: u.numericId }])
    setMentionQuery('')
    setMentionResults([])
  }

  const handleSubmit = async () => {
    if (isSubmitting) return
    setErrorText(null)

    if (media.length === 0) {
      setErrorText('Please add at least one photo or video before publishing.')
      return
    }
    if (caption.length > MOMENT_MEDIA_LIMITS.maxCaptionLen) {
      setErrorText(`Caption must be ${MOMENT_MEDIA_LIMITS.maxCaptionLen} characters or fewer.`)
      return
    }

    setIsSubmitting(true)
    const parsedTags = extractHashtags(hashtagsInput, caption)
    const mentionedIds = mentions.map((m) => m.id)

    try {
      // If user zoomed, panned, or chose a cropped frame on a local primary image, export exact WYSIWYG crop
      let workingMedia = [...media]
      const primary = workingMedia[0]
      const needsCanvasExport =
        primary &&
        primary.kind === 'IMAGE' &&
        primary.isBlobUrl &&
        primary.file &&
        !primary.mediaId &&
        (previewZoom > 1.01 ||
          Math.abs(previewPan.x) > 0.01 ||
          Math.abs(previewPan.y) > 0.01 ||
          mediaOrientation !== 'AUTO')

      if (needsCanvasExport && primary.file) {
        const img = new window.Image()
        img.src = primary.previewUrl
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve()
          img.onerror = () => reject(new Error('Could not process framed image.'))
        })
        const natW = img.naturalWidth || 1080
        const natH = img.naturalHeight || 1350
        const imgRatio = natW / natH
        const targetRatio =
          mediaOrientation === 'VERTICAL'
            ? 4 / 5
            : mediaOrientation === 'SQUARE'
              ? 1
              : mediaOrientation === 'HORIZONTAL'
                ? 16 / 10
                : Math.min(1.78, Math.max(0.5625, imgRatio))

        const coverW = imgRatio > targetRatio ? imgRatio / targetRatio : 1
        const coverH = imgRatio > targetRatio ? 1 : targetRatio / imgRatio
        const wPct = coverW * previewZoom * 100
        const hPct = coverH * previewZoom * 100
        const ovX = Math.max(0, wPct - 100)
        const ovY = Math.max(0, hPct - 100)
        const leftPct = -(ovX / 2) + previewPan.x * (ovX / 2)
        const topPct = -(ovY / 2) + previewPan.y * (ovY / 2)

        const sx = Math.max(0, ((-leftPct) / wPct) * natW)
        const sy = Math.max(0, ((-topPct) / hPct) * natH)
        const sw = Math.min(natW - sx, (100 / wPct) * natW)
        const sh = Math.min(natH - sy, (100 / hPct) * natH)

        const maxDim = 1440
        const outW = targetRatio >= 1 ? maxDim : Math.round(maxDim * targetRatio)
        const outH = targetRatio >= 1 ? Math.round(maxDim / targetRatio) : maxDim

        const canvas = document.createElement('canvas')
        canvas.width = outW
        canvas.height = outH
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH)
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, 'image/webp', 0.9),
          )
          if (blob) {
            const framedFile = new File([blob], `framed-${Date.now()}.webp`, {
              type: 'image/webp',
            })
            workingMedia[0] = { ...primary, file: framedFile }
          }
        }
      }

      // Upload any pending local files first
      const pendingItems = workingMedia.filter((m) => !m.mediaId && m.file)

      if (pendingItems.length > 0) {
        const controller = new AbortController()
        uploadAbortRef.current = controller
        setUploadProgress(5)

        const uploaded = await uploadMomentMedia(
          pendingItems.map((p) => p.file!),
          {
            onProgress: (pct) => setUploadProgress(pct),
            signal: controller.signal,
          },
        )
        uploadAbortRef.current = null

        let uIdx = 0
        workingMedia = workingMedia.map((item) => {
          if (!item.mediaId && item.file) {
            const up = uploaded[uIdx++]
            return up ? { ...item, mediaId: up.mediaId, thumbnailUrl: up.thumbnailUrl } : item
          }
          return item
        })
        setMedia(workingMedia)
      }

      const orderedMediaIds = workingMedia
        .map((m) => m.mediaId)
        .filter((id): id is string => Boolean(id))

      if (orderedMediaIds.length !== workingMedia.length) {
        throw new Error('Some media items could not be verified. Please remove and re-add them.')
      }

      if (editingMoment) {
        await updateMoment(editingMoment.id, {
          caption: caption.trim(),
          hashtags: parsedTags,
          mentionedUserIds: mentionedIds,
          location: location.trim() || undefined,
          visibility,
          mediaOrientation,
          mediaIds: orderedMediaIds,
        })
        showMomentToast('Post updated')
      } else {
        await publishMoment({
          caption: caption.trim(),
          hashtags: parsedTags,
          mentionedUserIds: mentionedIds,
          location: location.trim() || undefined,
          visibility,
          mediaOrientation,
          mediaIds: orderedMediaIds,
        })
        showMomentToast('Post published!')
      }

      closeComposer()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish Moment.'
      // Clear stale pending mediaIds if server reports expired/invalid reference so retry re-uploads
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('missing')) {
        setMedia((prev) => prev.map((m) => (m.file ? { ...m, mediaId: null } : m)))
      }
      setErrorText(msg)
    } finally {
      setIsSubmitting(false)
      setUploadProgress(null)
      uploadAbortRef.current = null
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {isComposerOpen && (
        <motion.div
          key="moment-composer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-night-deep/60 backdrop-blur-xs sm:items-center"
          onClick={() => !isSubmitting && closeComposer()}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lavender sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeComposer}
                aria-label="Close composer"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink disabled:opacity-50"
              >
                <X className="size-4" aria-hidden="true" />
              </button>

              <h2 className="text-sm font-extrabold text-ink">
                {editingMoment ? 'Edit Post' : isPreview ? 'Preview Post' : 'Create Post'}
              </h2>

              <button
                type="button"
                disabled={isSubmitting || media.length === 0}
                onClick={() => setIsPreview((p) => !p)}
                className="inline-flex items-center gap-1 rounded-full bg-lavender-light/30 px-3 py-1 text-[11px] font-bold text-plum-text disabled:opacity-40"
              >
                <Eye className="size-3.5" aria-hidden="true" />
                {isPreview ? 'Edit' : 'Preview'}
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {errorText && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                >
                  {errorText}
                </div>
              )}

              {uploadProgress !== null && (
                <div className="rounded-2xl border border-line bg-canvas p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span>Uploading media ({uploadProgress}%)...</span>
                    <button
                      type="button"
                      onClick={() => uploadAbortRef.current?.abort()}
                      className="text-rose-600 hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-lavender-light/30">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-lavender to-plum-text transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {isPreview ? (
                <div className="space-y-3 rounded-3xl border border-line bg-canvas p-3.5">
                  {media[0] && (() => {
                    const primary = media[0]
                    const previewStyle = getMomentAspectStyle(
                      mediaOrientation,
                      primary.width,
                      primary.height,
                    )
                    const hasDims = Boolean(primary.width && primary.height && primary.height > 0)
                    const imgRatio = hasDims ? primary.width! / primary.height! : 4 / 5
                    const targetRatio =
                      mediaOrientation === 'VERTICAL'
                        ? 4 / 5
                        : mediaOrientation === 'SQUARE'
                          ? 1
                          : mediaOrientation === 'HORIZONTAL'
                            ? 16 / 10
                            : Math.min(1.78, Math.max(0.5625, imgRatio))

                    const coverW = imgRatio > targetRatio ? imgRatio / targetRatio : 1
                    const coverH = imgRatio > targetRatio ? 1 : targetRatio / imgRatio
                    const wPct = coverW * previewZoom * 100
                    const hPct = coverH * previewZoom * 100
                    const ovX = Math.max(0, wPct - 100)
                    const ovY = Math.max(0, hPct - 100)
                    const leftPct = -(ovX / 2) + previewPan.x * (ovX / 2)
                    const topPct = -(ovY / 2) + previewPan.y * (ovY / 2)
                    const canDrag = primary.kind === 'IMAGE' && primary.isBlobUrl && (ovX > 0.5 || ovY > 0.5)

                    return (
                      <div className="space-y-2.5">
                        <div
                          style={previewStyle}
                          onPointerDown={(e) => {
                            if (!canDrag) return
                            const rect = e.currentTarget.getBoundingClientRect()
                            e.currentTarget.setPointerCapture(e.pointerId)
                            dragStateRef.current = {
                              startX: e.clientX,
                              startY: e.clientY,
                              startPanX: previewPan.x,
                              startPanY: previewPan.y,
                              boxW: rect.width,
                              boxH: rect.height,
                            }
                          }}
                          onPointerMove={(e) => {
                            const st = dragStateRef.current
                            if (!st) return
                            const dxPct = ((e.clientX - st.startX) / Math.max(1, st.boxW)) * 100
                            const dyPct = ((e.clientY - st.startY) / Math.max(1, st.boxH)) * 100
                            const nextX =
                              ovX > 0.5
                                ? Math.max(-1, Math.min(1, st.startPanX + dxPct / (ovX / 2)))
                                : 0
                            const nextY =
                              ovY > 0.5
                                ? Math.max(-1, Math.min(1, st.startPanY + dyPct / (ovY / 2)))
                                : 0
                            livePanRef.current = { x: nextX, y: nextY }
                            if (previewImgRef.current) {
                              previewImgRef.current.style.left = `${-(ovX / 2) + nextX * (ovX / 2)}%`
                              previewImgRef.current.style.top = `${-(ovY / 2) + nextY * (ovY / 2)}%`
                            }
                          }}
                          onPointerUp={() => {
                            if (!dragStateRef.current) return
                            dragStateRef.current = null
                            setPreviewPan(livePanRef.current)
                          }}
                          onPointerCancel={() => {
                            if (!dragStateRef.current) return
                            dragStateRef.current = null
                            setPreviewPan(livePanRef.current)
                          }}
                          className={cn(
                            'relative w-full overflow-hidden rounded-2xl border border-line bg-surface select-none',
                            canDrag && 'touch-none cursor-grab active:cursor-grabbing',
                          )}
                        >
                          {primary.kind === 'VIDEO' ? (
                            primary.isBlobUrl ? (
                              <video src={primary.previewUrl} controls className="h-full w-full object-cover" />
                            ) : (
                              <MomentMediaVideo
                                src={primary.previewUrl}
                                poster={primary.thumbnailUrl}
                                fit="cover"
                              />
                            )
                          ) : primary.isBlobUrl ? (
                            <img
                              ref={previewImgRef}
                              src={primary.previewUrl}
                              alt="Preview"
                              draggable={false}
                              style={{
                                width: `${wPct}%`,
                                height: `${hPct}%`,
                                left: `${leftPct}%`,
                                top: `${topPct}%`,
                              }}
                              className="pointer-events-none absolute max-w-none object-cover"
                            />
                          ) : (
                            <MomentMediaImage src={primary.previewUrl} alt="Preview" fit="cover" />
                          )}
                        </div>

                        {primary.kind === 'IMAGE' && primary.isBlobUrl && (
                          <div className="space-y-2 rounded-2xl border border-line bg-surface p-2.5">
                            <div className="grid grid-cols-4 gap-1">
                              {(
                                [
                                  { id: 'AUTO', label: 'Original' },
                                  { id: 'VERTICAL', label: '4:5' },
                                  { id: 'SQUARE', label: '1:1' },
                                  { id: 'HORIZONTAL', label: '16:10' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setMediaOrientation(opt.id)
                                    setPreviewPan({ x: 0, y: 0 })
                                  }}
                                  className={cn(
                                    'rounded-xl py-1.5 text-[11px] font-bold transition',
                                    mediaOrientation === opt.id
                                      ? 'bg-lavender text-white shadow-xs'
                                      : 'bg-canvas text-ink-soft hover:text-ink',
                                  )}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                aria-label="Zoom out"
                                onClick={() => setPreviewZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                                className="grid size-7 shrink-0 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
                              >
                                <ZoomOut className="size-3.5" aria-hidden="true" />
                              </button>
                              <input
                                type="range"
                                min={1}
                                max={2.5}
                                step={0.05}
                                value={previewZoom}
                                onChange={(e) => setPreviewZoom(Number(e.target.value))}
                                aria-label="Zoom level"
                                className="h-1.5 w-full accent-lavender"
                              />
                              <button
                                type="button"
                                aria-label="Zoom in"
                                onClick={() => setPreviewZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                                className="grid size-7 shrink-0 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
                              >
                                <ZoomIn className="size-3.5" aria-hidden="true" />
                              </button>
                              {(previewZoom > 1.01 ||
                                Math.abs(previewPan.x) > 0.01 ||
                                Math.abs(previewPan.y) > 0.01) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewZoom(1)
                                    setPreviewPan({ x: 0, y: 0 })
                                  }}
                                  aria-label="Reset zoom and position"
                                  className="grid size-7 shrink-0 place-items-center rounded-full bg-canvas text-plum-text hover:bg-lavender/15"
                                >
                                  <RotateCcw className="size-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            <p className="text-center text-[10px] font-medium text-ink-soft">
                              {canDrag
                                ? 'Drag photo to reposition · Slide to zoom'
                                : 'Slide to zoom in · Choose Original for zero black bars'}
                            </p>
                          </div>
                        )}
                      </div>
                    )
                  })()}
                  <p className="text-sm text-ink">{caption.trim() || 'No caption'}</p>
                  {extractHashtags(hashtagsInput, caption).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {extractHashtags(hashtagsInput, caption).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-lavender-light/30 px-2.5 py-0.5 text-[11px] font-bold text-plum-text"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[11px] text-ink-soft">
                    <span>{visibility === 'PUBLIC' ? 'Public' : 'Followers only'}</span>
                    {location.trim() && <span>· {location.trim()}</span>}
                  </div>
                </div>
              ) : (
                <>
                  {/* Media Picker */}
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-ink">
                        Media ({media.length}/{MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment})
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => imageInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-bold text-plum-text hover:bg-lavender-light/20 disabled:opacity-50"
                        >
                          <ImagePlus className="size-3.5" aria-hidden="true" />
                          Photos
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting || videoCount >= MOMENT_MEDIA_LIMITS.maxVideosPerMoment}
                          onClick={() => videoInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-bold text-plum-text hover:bg-lavender-light/20 disabled:opacity-40"
                        >
                          <Film className="size-3.5" aria-hidden="true" />
                          Video
                        </button>
                      </div>
                    </div>

                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      multiple
                      onChange={handleImageFiles}
                      className="hidden"
                    />
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleVideoFile}
                      className="hidden"
                    />

                    {media.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="mt-2.5 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-lavender/45 bg-canvas py-8 text-center transition hover:border-lavender"
                      >
                        <Sparkles className="size-6 text-lavender" aria-hidden="true" />
                        <p className="text-xs font-bold text-ink">Add up to 10 photos &amp; 1 video</p>
                        <p className="text-[11px] text-ink-soft">
                          Images ≤ 5 MB · Video ≤ 20 MB (max 60s)
                        </p>
                      </button>
                    ) : (
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
                        {media.map((item, idx) => (
                          <div
                            key={item.localId}
                            className="group relative aspect-square overflow-hidden rounded-2xl border border-line bg-night-deep"
                          >
                            {item.kind === 'VIDEO' ? (
                              item.isBlobUrl ? (
                                <video src={item.previewUrl} className="h-full w-full object-cover" muted />
                              ) : (
                                <MomentMediaImage
                                  src={item.thumbnailUrl || item.previewUrl}
                                  alt={`Media ${idx + 1}`}
                                />
                              )
                            ) : item.isBlobUrl ? (
                              <img src={item.previewUrl} alt={`Media ${idx + 1}`} className="h-full w-full object-cover" />
                            ) : (
                              <MomentMediaImage src={item.previewUrl} alt={`Media ${idx + 1}`} />
                            )}

                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => removeMedia(item.localId)}
                              aria-label="Remove media"
                              className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-night-deep/80 text-white"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                            </button>

                            {media.length > 1 && (
                              <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                                <button
                                  type="button"
                                  disabled={idx === 0 || isSubmitting}
                                  onClick={() => moveMedia(idx, -1)}
                                  aria-label="Move left"
                                  className="grid size-5.5 place-items-center rounded-full bg-night-deep/75 text-white disabled:opacity-30"
                                >
                                  <ArrowLeft className="size-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === media.length - 1 || isSubmitting}
                                  onClick={() => moveMedia(idx, 1)}
                                  aria-label="Move right"
                                  className="grid size-5.5 place-items-center rounded-full bg-night-deep/75 text-white disabled:opacity-30"
                                >
                                  <ArrowRight className="size-3" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Orientation Selector + Smart Recommendation */}
                    {media.length > 0 && (() => {
                      const primary = media[0]
                      const hasDims = Boolean(primary?.width && primary?.height && primary.height > 0)
                      const isWide = hasDims && (primary.width! / primary.height!) > 1.1
                      const isTall = hasDims && (primary.height! / primary.width!) > 1.1
                      const recommendedLabel = isWide
                        ? 'Auto or Horizontal (keeps full wide image visible)'
                        : isTall
                          ? 'Auto or Vertical (best fit for tall photos)'
                          : 'Auto (Full Fit — no cropping)'

                      return (
                        <div className="mt-3 rounded-2xl border border-line bg-canvas p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-ink">Post Orientation</span>
                            <span className="text-[10px] font-bold text-plum-text">
                              Recommended: {isWide ? 'Auto / Horizontal' : isTall ? 'Auto / Vertical' : 'Auto'}
                            </span>
                          </div>

                          <div className="mt-2 grid grid-cols-4 gap-1.5">
                            {(
                              [
                                { id: 'AUTO', label: 'Original' },
                                { id: 'VERTICAL', label: '4:5' },
                                { id: 'SQUARE', label: '1:1' },
                                { id: 'HORIZONTAL', label: '16:10' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => {
                                  setMediaOrientation(opt.id)
                                  setPreviewPan({ x: 0, y: 0 })
                                }}
                                className={cn(
                                  'rounded-xl border px-2 py-1.5 text-[11px] font-bold transition',
                                  mediaOrientation === opt.id
                                    ? 'border-lavender bg-lavender text-white shadow-xs'
                                    : 'border-line bg-surface text-ink-soft hover:text-ink',
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          <p className="mt-1.5 text-[10px] text-ink-soft">
                            {isWide && mediaOrientation === 'VERTICAL'
                              ? 'Tip: This is a wide photo. Auto or Horizontal fits it best.'
                              : isTall && mediaOrientation === 'HORIZONTAL'
                                ? 'Tip: This is a tall photo. Auto or Vertical fits it best.'
                                : `Best orientation: ${recommendedLabel}. All areas stay visible.`}
                          </p>
                        </div>
                      )
                    })()}
                  </div>

                  {/* Caption */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="moment-caption" className="text-xs font-bold text-ink">
                        Caption
                      </label>
                      <span
                        className={cn(
                          'text-[11px] font-semibold tabular-nums',
                          caption.length > MOMENT_MEDIA_LIMITS.maxCaptionLen ? 'text-rose-600' : 'text-ink-soft',
                        )}
                      >
                        {caption.length}/{MOMENT_MEDIA_LIMITS.maxCaptionLen}
                      </span>
                    </div>
                    <textarea
                      id="moment-caption"
                      rows={3}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Write something about this Post..."
                      className="mt-1.5 w-full resize-none rounded-2xl border border-line bg-canvas p-3 text-sm text-ink outline-none focus:border-lavender"
                    />
                  </div>

                  {/* Hashtags & Location */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2">
                      <Hash className="size-4 shrink-0 text-lavender" aria-hidden="true" />
                      <input
                        type="text"
                        value={hashtagsInput}
                        onChange={(e) => setHashtagsInput(e.target.value)}
                        placeholder="vibes, music, chill"
                        className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
                      />
                    </div>
                    <div className="flex items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2">
                      <MapPin className="size-4 shrink-0 text-plum-text" aria-hidden="true" />
                      <input
                        type="text"
                        maxLength={MOMENT_MEDIA_LIMITS.maxLocationLen}
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Location (optional)"
                        className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
                      />
                    </div>
                  </div>

                  {/* Tag People (Explicit verified user mentions) */}
                  <div>
                    <label className="text-xs font-bold text-ink">
                      Tag People ({mentions.length}/{MOMENT_MEDIA_LIMITS.maxMentions})
                    </label>
                    {mentions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {mentions.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 rounded-full bg-lavender-light/35 px-2.5 py-0.5 text-[11px] font-bold text-plum-text"
                          >
                            @{m.name}
                            {m.numericId ? ` (${m.numericId})` : ''}
                            <button
                              type="button"
                              onClick={() =>
                                setMentions((prev) => prev.filter((x) => x.id !== m.id))
                              }
                              aria-label={`Remove ${m.name}`}
                              className="hover:text-ink"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="relative mt-1.5">
                      <div className="flex items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2">
                        <AtSign className="size-3.5 shrink-0 text-lavender" aria-hidden="true" />
                        <input
                          type="text"
                          value={mentionQuery}
                          onChange={(e) => setMentionQuery(e.target.value)}
                          placeholder="Search by name or numeric ID..."
                          className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
                        />
                        {mentionSearching && <Loader2 className="size-3.5 animate-spin text-lavender" />}
                      </div>
                      {mentionResults.length > 0 && (
                        <ul className="mt-1 max-h-36 overflow-y-auto rounded-2xl border border-line bg-surface p-1 shadow-card">
                          {mentionResults.map((u) => (
                            <li key={u.id}>
                              <button
                                type="button"
                                onClick={() => addMention(u)}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-canvas"
                              >
                                <span className="font-bold text-ink">{u.name}</span>
                                <span className="text-[10px] text-ink-soft">ID: {u.numericId}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Visibility */}
                  <div>
                    <span className="text-xs font-bold text-ink">Who can see this?</span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibility('PUBLIC')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-bold transition',
                          visibility === 'PUBLIC'
                            ? 'border-lavender bg-lavender-light/30 text-plum-text'
                            : 'border-line bg-canvas text-ink-soft',
                        )}
                      >
                        <Globe className="size-3.5" aria-hidden="true" />
                        Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibility('FOLLOWERS')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-bold transition',
                          visibility === 'FOLLOWERS'
                            ? 'border-lavender bg-lavender-light/30 text-plum-text'
                            : 'border-line bg-canvas text-ink-soft',
                        )}
                      >
                        <Lock className="size-3.5" aria-hidden="true" />
                        Followers
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-line bg-surface px-4 py-3">
              <button
                type="button"
                disabled={isSubmitting || media.length === 0}
                onClick={() => void handleSubmit()}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-lavender to-plum-text py-3 text-sm font-extrabold text-white shadow-card transition active:scale-[0.99] disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {isSubmitting
                  ? uploadProgress !== null
                    ? `Uploading ${uploadProgress}%...`
                    : editingMoment
                      ? 'Saving...'
                      : 'Publishing...'
                  : editingMoment
                    ? 'Save Changes'
                    : 'Publish Post'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
