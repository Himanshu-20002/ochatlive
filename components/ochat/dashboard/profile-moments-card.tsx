'use client'

import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImagePlus,
  Loader2,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { type ChangeEvent, memo, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  deleteProfilePhoto,
  type OChatUserPhoto,
  reorderProfilePhotos,
  togglePhotoLike,
  uploadProfilePhoto,
} from '@/lib/auth-client'
import { cn } from '@/lib/utils'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_PHOTOS = 6

type ProfileMomentsCardProps = {
  photos: OChatUserPhoto[]
  isOwner?: boolean
  onPhotosChange: (photos: OChatUserPhoto[]) => void
}

export const ProfileMomentsCard = memo(function ProfileMomentsCard({
  photos,
  isOwner = true,
  onPhotosChange,
}: ProfileMomentsCardProps) {
  const [uploading, setUploading] = useState(false)
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null)
  const [liking, setLiking] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [isManageOpen, setIsManageOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const displayPhotos = photos.filter((p) => Boolean(p?.url?.trim()))
  const heroPhoto = displayPhotos[0] ?? null
  const totalLikes = displayPhotos.reduce((sum, p) => sum + (p.likesCount ?? 0), 0)
  const extraCount = Math.max(0, displayPhotos.length - 3)

  const openFilePicker = () => {
    setErrorText(null)
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrorText('Please choose a JPEG, PNG, WebP, or AVIF image.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setErrorText('Photo must be 5 MB or smaller.')
      return
    }
    if (photos.length >= MAX_PHOTOS) {
      setErrorText(`You can upload up to ${MAX_PHOTOS} photos.`)
      return
    }

    setUploading(true)
    setErrorText(null)
    try {
      const created = await uploadProfilePhoto(file)
      onPhotosChange([...photos, created])
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Photo upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleToggleLike = async (photo: OChatUserPhoto) => {
    if (liking) return
    setLiking(true)
    try {
      const updated = await togglePhotoLike(photo.id)
      onPhotosChange(photos.map((p) => (p.id === updated.id ? updated : p)))
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not update like')
    } finally {
      setLiking(false)
    }
  }

  const handleMakeMain = async (photoId: string) => {
    setBusyPhotoId(photoId)
    setErrorText(null)
    try {
      const nextOrder = [photoId, ...photos.filter((p) => p.id !== photoId).map((p) => p.id)]
      const reordered = await reorderProfilePhotos(nextOrder)
      onPhotosChange(reordered)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not reorder photos')
    } finally {
      setBusyPhotoId(null)
    }
  }

  const handleDelete = async (photoId: string) => {
    if (photos.length <= 1) {
      setErrorText('At least 1 photo is required on your profile.')
      return
    }
    setBusyPhotoId(photoId)
    setErrorText(null)
    try {
      const remaining = await deleteProfilePhoto(photoId)
      onPhotosChange(remaining)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not delete photo')
    } finally {
      setBusyPhotoId(null)
    }
  }

  const activeLightboxPhoto = lightboxIndex !== null ? displayPhotos[lightboxIndex] ?? null : null

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handleFileChange}
        className="hidden"
      />

      <section
        aria-labelledby="moments-heading"
        className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 id="moments-heading" className="text-base font-extrabold tracking-tight text-ink">
              Moments
            </h2>
            <span className="text-xs font-semibold text-ink-soft">
              ({photos.length}/{MAX_PHOTOS})
            </span>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setErrorText(null)
                setIsManageOpen(true)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-bold text-plum-text transition-colors hover:bg-lavender-light/35"
            >
              <Pencil className="size-3" aria-hidden="true" />
              Manage
            </button>
          )}
        </div>

        {errorText && !isManageOpen && (
          <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700">
            {errorText}
          </p>
        )}

        {/* Asymmetric 3-Photo Bento Collage (portrait-friendly height, full-scene object-contain, zero GPU blur cost) */}
        <div className="relative mt-3 grid h-[276px] grid-cols-[1.25fr_1fr] grid-rows-[minmax(0,1fr)] gap-2.5 sm:h-[304px]">
          {/* Left Hero Slot */}
          {heroPhoto ? (
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              aria-label="View main photo"
              className="group relative h-full min-h-0 w-full overflow-hidden rounded-[20px] bg-gradient-to-br from-[#23163b] via-[#170f29] to-[#0f0a1c] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lavender"
            >
              <img
                src={heroPhoto.url}
                alt="Main Moment"
                decoding="async"
                className="relative z-10 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </button>
          ) : (
            <button
              type="button"
              disabled={!isOwner || uploading}
              onClick={openFilePicker}
              className="flex h-full min-h-0 flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed border-lavender/50 bg-lavender/6 p-3 text-center transition-colors hover:bg-lavender/12"
            >
              {uploading ? (
                <Loader2 className="size-6 animate-spin text-lavender" />
              ) : (
                <Camera className="size-6 text-lavender" aria-hidden="true" />
              )}
              <span className="text-xs font-bold text-ink">
                {uploading ? 'Uploading...' : 'Add your first Moment'}
              </span>
            </button>
          )}

          {/* Right Stacked Column */}
          <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5">
            {[1, 2].map((idx) => {
              const photo = displayPhotos[idx]
              if (photo) {
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    aria-label={`View moment ${idx + 1}`}
                    className="group relative h-full min-h-0 w-full overflow-hidden rounded-[18px] bg-gradient-to-br from-[#23163b] via-[#170f29] to-[#0f0a1c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lavender"
                  >
                    <img
                      src={photo.url}
                      alt={`Moment ${idx + 1}`}
                      loading="eager"
                      decoding="async"
                      className="relative z-10 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {idx === 2 && extraCount > 0 && (
                      <span className="absolute inset-0 z-20 grid place-items-center bg-night-deep/45 text-sm font-black text-white backdrop-blur-[1px]">
                        +{extraCount}
                      </span>
                    )}
                  </button>
                )
              }

              if (!isOwner) {
                return <div key={idx} className="h-full min-h-0 rounded-[18px] bg-canvas/70" />
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={uploading}
                  onClick={openFilePicker}
                  className="flex h-full min-h-0 flex-col items-center justify-center gap-1 rounded-[18px] border border-dashed border-line bg-canvas text-ink-soft transition-colors hover:border-lavender/60 hover:text-plum-text disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin text-lavender" />
                  ) : (
                    <ImagePlus className="size-4" aria-hidden="true" />
                  )}
                  <span className="text-[10px] font-bold">Add photo</span>
                </button>
              )
            })}
          </div>

          {/* Floating Pink Heart Button (bottom-right overlap) */}
          {heroPhoto && (
            <button
              type="button"
              disabled={liking}
              onClick={() => handleToggleLike(heroPhoto)}
              aria-label={heroPhoto.likedByMe ? 'Unlike moment' : 'Like moment'}
              className={cn(
                'absolute -right-1.5 -bottom-2 z-10 flex items-center justify-center gap-1 rounded-full bg-rose-500 text-white shadow-md ring-[3px] ring-surface transition-transform active:scale-90',
                totalLikes > 0 ? 'h-10 px-3' : 'size-10',
              )}
            >
              <Heart className="size-4.5 fill-white text-white" aria-hidden="true" />
              {totalLikes > 0 && <span className="text-xs font-extrabold tabular-nums">{totalLikes}</span>}
            </button>
          )}
        </div>
      </section>

      {/* Fullscreen Lightbox Viewer */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night-deep/92 p-4 backdrop-blur-sm"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative flex w-full max-w-md flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between text-white">
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold tabular-nums">
                {lightboxIndex + 1} / {displayPhotos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close photo viewer"
                className="grid size-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="size-4.5" />
              </button>
            </div>

            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl bg-black/40 shadow-2xl">
              <img
                src={activeLightboxPhoto.url}
                alt={`Moment ${lightboxIndex + 1}`}
                className="h-full w-full object-contain"
              />

              {displayPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex - 1 + displayPhotos.length) % displayPhotos.length)
                    }
                    aria-label="Previous photo"
                    className="absolute top-1/2 left-2.5 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-night-deep/65 text-white backdrop-blur-xs"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % displayPhotos.length)}
                    aria-label="Next photo"
                    className="absolute top-1/2 right-2.5 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-night-deep/65 text-white backdrop-blur-xs"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={liking}
              onClick={() => handleToggleLike(activeLightboxPhoto)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-extrabold shadow-md transition-transform active:scale-95',
                activeLightboxPhoto.likedByMe
                  ? 'bg-rose-500 text-white'
                  : 'bg-white/15 text-white hover:bg-white/25',
              )}
            >
              <Heart
                className={cn('size-4', activeLightboxPhoto.likedByMe && 'fill-white')}
                aria-hidden="true"
              />
              {activeLightboxPhoto.likesCount} {activeLightboxPhoto.likesCount === 1 ? 'Like' : 'Likes'}
            </button>
          </div>
        </div>
      )}

      {/* Manage Moments Modal (portaled to document.body so it sits above bottom nav) */}
      {mounted &&
        isManageOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manage Moments"
            className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/45 backdrop-blur-xs sm:items-center sm:p-4 md:mx-auto md:max-w-md"
            onClick={() => setIsManageOpen(false)}
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full overflow-y-auto rounded-t-[24px] border border-line bg-surface p-5 pb-6 shadow-lavender sm:rounded-[24px]"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">Manage Moments</h2>
                <p className="text-[11px] text-ink-soft">
                  Keep 1 to {MAX_PHOTOS} photos. Your first photo is the main hero tile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsManageOpen(false)}
                aria-label="Close manage moments"
                className="grid size-8 place-items-center rounded-full border border-line text-ink-soft hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {errorText && (
              <p role="alert" className="mt-3 rounded-[14px] bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {errorText}
              </p>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {displayPhotos.map((photo, idx) => {
                const isMain = idx === 0
                const isBusy = busyPhotoId === photo.id
                return (
                  <div
                    key={photo.id}
                    className={cn(
                      'relative aspect-[3/4] overflow-hidden rounded-[14px] border bg-canvas shadow-xs',
                      isMain ? 'border-lavender ring-2 ring-lavender/35' : 'border-line',
                    )}
                  >
                    <img src={photo.url} alt={`Moment ${idx + 1}`} className="h-full w-full object-cover" />

                    {isMain ? (
                      <span className="pointer-events-none absolute top-2 left-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-lavender to-plum-text px-2 py-0.5 text-[9px] font-extrabold text-white shadow-xs">
                        <Star className="size-2.5 fill-white" aria-hidden="true" />
                        Main
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleMakeMain(photo.id)
                        }}
                        className="absolute bottom-2 left-2 z-20 cursor-pointer rounded-full bg-black/65 px-2.5 py-1 text-[9px] font-bold text-white ring-1 ring-white/20 backdrop-blur-xs transition hover:bg-lavender active:scale-95"
                      >
                        {isBusy ? '...' : 'Set Main'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy || photos.length <= 1}
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleDelete(photo.id)
                      }}
                      title={photos.length <= 1 ? 'At least 1 photo is required' : 'Delete photo'}
                      aria-label={`Delete photo ${idx + 1}`}
                      className="absolute top-2 right-2 z-20 grid size-7.5 cursor-pointer place-items-center rounded-full bg-black/65 text-white shadow-sm ring-1 ring-white/25 backdrop-blur-xs transition hover:bg-rose-600 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                    </button>
                  </div>
                )
              })}

              {photos.length < MAX_PHOTOS && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={openFilePicker}
                  className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed border-lavender/50 bg-lavender/6 text-plum-text transition-colors hover:bg-lavender/12 disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="size-5 animate-spin text-lavender" />
                  ) : (
                    <ImagePlus className="size-5" aria-hidden="true" />
                  )}
                  <span className="text-[10px] font-extrabold">{uploading ? 'Uploading...' : 'Add Photo'}</span>
                </button>
              )}
            </div>

            {photos.length <= 1 && (
              <p className="mt-3 text-center text-[11px] font-medium text-ink-soft">
                At least 1 photo is required on your profile. Add another photo to replace or remove this one.
              </p>
            )}
          </div>
        </div>,
          document.body,
        )}
    </>
  )
})
