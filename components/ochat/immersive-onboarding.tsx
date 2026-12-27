'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Coins,
  Crown,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

import { getAvatarsForGender, OCHAT_INTEREST_OPTIONS, PRESET_AVATARS } from '@/Data/onboarding-data'
import {
  completeOnboarding,
  deleteProfilePhoto,
  fetchMyPhotos,
  type OChatUserPhoto,
  uploadProfilePhoto,
} from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type GenderOption = 'BOY' | 'GIRL' | 'OTHER'

type ImmersiveOnboardingProps = {
  initialName: string
  onComplete: () => void
}

const GENDER_OPTIONS: { id: GenderOption; label: string; vibe: string; ring: string }[] = [
  { id: 'BOY', label: 'Boy', vibe: 'Royal Purple', ring: 'border-purple-400 bg-purple-500/15 text-purple-900' },
  { id: 'GIRL', label: 'Girl', vibe: 'Velvet Pink', ring: 'border-pink-400 bg-pink-500/15 text-pink-900' },
  { id: 'OTHER', label: 'Other', vibe: 'Cosmic Gold', ring: 'border-amber-400 bg-amber-500/15 text-amber-900' },
]

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_PHOTOS = 6

export function ImmersiveOnboarding({ initialName, onComplete }: ImmersiveOnboardingProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [name, setName] = useState(initialName || 'OchatLive Explorer')
  const [age, setAge] = useState('21')
  const [gender, setGender] = useState<GenderOption>('OTHER')
  const [avatarUrl, setAvatarUrl] = useState<string>('')
  const [useMainPhotoAsAvatar, setUseMainPhotoAsAvatar] = useState(false)
  const [photos, setPhotos] = useState<OChatUserPhoto[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [interests, setInterests] = useState<string[]>(['🎵 Midnight Music', '🎮 Game Party', '🎤 Voice Rooms'])
  const [saving, setSaving] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let active = true
    fetchMyPhotos()
      .then((existing) => {
        if (active && existing.length > 0) {
          setPhotos(existing)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const genderPresetAvatars = getAvatarsForGender(gender)

  // If user switches gender while a mismatched preset avatar is selected, switch to the first matching preset
  useEffect(() => {
    const isCurrentPreset = PRESET_AVATARS.some((av) => av.src === avatarUrl)
    const isAllowedForGender = genderPresetAvatars.some((av) => av.src === avatarUrl)
    if (isCurrentPreset && !isAllowedForGender && genderPresetAvatars[0]) {
      setAvatarUrl(genderPresetAvatars[0].src)
    }
  }, [gender, avatarUrl, genderPresetAvatars])

  const avatarChoices = genderPresetAvatars

  const toggleInterest = (tag: string) => {
    setErrorText(null)
    setInterests((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag)
      }
      if (prev.length >= 6) {
        setErrorText('You can pick up to 6 interests.')
        return prev
      }
      return [...prev, tag]
    })
  }

  const triggerPhotoPicker = () => {
    setErrorText(null)
    fileInputRef.current?.click()
  }

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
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

    setUploadingPhoto(true)
    setErrorText(null)
    try {
      const uploaded = await uploadProfilePhoto(file)
      setPhotos((prev) => [...prev, uploaded])
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Photo upload failed')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleRemovePhoto = async (photoId: string) => {
    if (photos.length <= 1) {
      setErrorText('At least 1 photo is required. Upload another photo first to replace this one.')
      return
    }
    setDeletingPhotoId(photoId)
    setErrorText(null)
    try {
      const remaining = await deleteProfilePhoto(photoId)
      setPhotos(remaining)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not delete photo')
    } finally {
      setDeletingPhotoId(null)
    }
  }

  const handleNextFromStep1 = () => {
    const parsedAge = Number(age)
    if (name.trim().length < 2) {
      setErrorText('Display name must be at least 2 characters.')
      return
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 100) {
      setErrorText('You must be at least 18 years old to join OchatLive.')
      return
    }
    setErrorText(null)
    setStep(2)
  }

  const handleNextFromStep2 = () => {
    if (photos.length < 1) {
      setErrorText('Please upload at least 1 photo to continue.')
      return
    }
    setErrorText(null)
    setStep(3)
  }

  const handleNextFromStep3 = () => {
    if (interests.length < 3) {
      setErrorText('Pick at least 3 interests so we can personalize your profile.')
      return
    }
    setErrorText(null)
    setStep(4)
  }

  const handleFinish = async () => {
    if (photos.length < 1) {
      setErrorText('Please upload at least 1 photo to complete onboarding.')
      setStep(2)
      return
    }
    setSaving(true)
    setErrorText(null)
    try {
      const finalAvatar = useMainPhotoAsAvatar && photos[0]?.url ? photos[0].url : avatarUrl
      await completeOnboarding({
        age: Number(age),
        gender,
        name: name.trim(),
        ...(finalAvatar ? { avatarUrl: finalAvatar } : {}),
        interests,
      })
      onComplete()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not complete onboarding')
    } finally {
      setSaving(false)
    }
  }

  const activeGenderMeta = GENDER_OPTIONS.find((g) => g.id === gender) ?? GENDER_OPTIONS[2]
  const previewAvatar = useMainPhotoAsAvatar && photos[0]?.url ? photos[0].url : avatarUrl

  return (
    <div className="mt-3 flex flex-col">
      {/* Hidden shared file input for Step 2 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handlePhotoSelected}
        className="hidden"
      />

      {/* Step Progress Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-1.5" aria-label={`Onboarding step ${step} of 4`}>
          {[1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors duration-300',
                idx <= step ? 'bg-lavender' : 'bg-line',
              )}
            />
          ))}
        </div>
        <span className="text-[11px] font-bold text-ink-soft">{step}/4</span>
      </div>

      {errorText && (
        <p role="alert" className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
          {errorText}
        </p>
      )}

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.22 }}
            className="mt-3.5 flex flex-col gap-3"
          >
            {/* Live Profile Card Preview */}
            <div className="flex items-center gap-3 rounded-2xl border border-lavender/35 bg-gradient-to-r from-[#2b1a4d] via-[#4a2b75] to-[#6d3d8c] p-3 text-white shadow-sm">
              <span className="relative grid size-13 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 ring-2 ring-amber-300">
                {previewAvatar ? (
                  <img
                    src={previewAvatar}
                    alt={name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                        e.currentTarget.src = PRESET_AVATARS[0].src
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="size-6 text-purple-100/80" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-extrabold">{name.trim() || 'OchatLive Explorer'}</p>
                  <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[9px] font-black text-amber-200">
                    {age || '18'}
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-purple-100/85">
                  <Crown className="size-3 text-amber-300" aria-hidden="true" />
                  <span>NEW · {activeGenderMeta.vibe}</span>
                </p>
              </div>
            </div>

            {/* Avatar Picker */}
            <div>
              <span className="text-xs font-bold text-ink">Choose your avatar</span>
              <div className="mt-1.5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {avatarChoices.map((av) => {
                  const selected = avatarUrl === av.src
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setAvatarUrl(av.src)}
                      className={cn(
                        'relative flex shrink-0 flex-col items-center gap-1 rounded-2xl border p-1.5 transition-all',
                        selected ? 'border-lavender bg-lavender/12 shadow-xs' : 'border-line bg-canvas hover:bg-line/40',
                      )}
                    >
                      <span className="relative size-11 overflow-hidden rounded-full">
                        <img
                          src={av.src}
                          alt={av.label}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                              e.currentTarget.src = PRESET_AVATARS[0].src
                            }
                          }}
                          className="h-full w-full object-cover"
                        />
                      </span>
                      <span className="text-[9px] font-bold text-ink-soft">{av.label}</span>
                      {selected && (
                        <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-lavender text-white">
                          <Check className="size-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-[1fr_84px] gap-2.5">
              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                Display Name
                <input
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-2xl border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                Age (18+)
                <input
                  type="number"
                  min={18}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="rounded-2xl border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">Your Throne Vibe</span>
                <span className="text-[10px] font-semibold text-ink-soft">Can only be set once</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {GENDER_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setGender(option.id)}
                    className={cn(
                      'rounded-2xl border px-2 py-2 text-center transition-all',
                      gender === option.id
                        ? option.ring
                        : 'border-line bg-canvas text-ink hover:bg-line/50',
                    )}
                  >
                    <span className="block text-xs font-extrabold">{option.label}</span>
                    <span className="block text-[9px] opacity-75">{option.vibe}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextFromStep1}
              className="bg-brand-primary mt-1 flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98]"
            >
              Add Your Photos
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.22 }}
            className="mt-3.5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl font-medium text-ink">Add your Moments</h2>
                <p className="text-xs text-ink-soft">Upload at least 1 photo (up to 6) for your profile.</p>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold',
                  photos.length >= 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700',
                )}
              >
                {photos.length}/{MAX_PHOTOS}
              </span>
            </div>

            {/* Bento 3-Slot Upload Grid */}
            <div className="grid h-[196px] grid-cols-[1.48fr_1fr] gap-2.5">
              {/* Primary Left Hero Slot (Required) */}
              {photos[0] ? (
                <div className="group relative h-full overflow-hidden rounded-[20px] border border-lavender/40 bg-canvas">
                  <img src={photos[0].url} alt="Main Moment" className="h-full w-full object-cover" />
                  <span className="absolute top-2 left-2 rounded-full bg-night-deep/75 px-2 py-0.5 text-[9px] font-extrabold text-white backdrop-blur-xs">
                    Main
                  </span>
                  {photos.length > 1 && (
                    <button
                      type="button"
                      disabled={deletingPhotoId === photos[0].id}
                      onClick={() => handleRemovePhoto(photos[0].id)}
                      aria-label="Remove main photo"
                      className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-night-deep/75 text-white transition-transform hover:scale-105"
                    >
                      {deletingPhotoId === photos[0].id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <X className="size-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={triggerPhotoPicker}
                  className="flex h-full flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed border-lavender/60 bg-lavender/6 p-3 text-center transition-colors hover:bg-lavender/12 disabled:opacity-60"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="size-6 animate-spin text-lavender" />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-full bg-lavender text-white shadow-xs">
                      <Camera className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <span className="text-xs font-extrabold text-ink">
                    {uploadingPhoto ? 'Uploading...' : 'Main Photo'}
                  </span>
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-extrabold text-rose-700">
                    Required
                  </span>
                </button>
              )}

              {/* Right Column: Two Stacked Optional Slots */}
              <div className="grid grid-rows-2 gap-2.5">
                {[1, 2].map((slotIdx) => {
                  const photo = photos[slotIdx]
                  if (photo) {
                    return (
                      <div
                        key={photo.id}
                        className="relative h-full overflow-hidden rounded-[16px] border border-line bg-canvas"
                      >
                        <img src={photo.url} alt={`Moment ${slotIdx + 1}`} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          disabled={deletingPhotoId === photo.id}
                          onClick={() => handleRemovePhoto(photo.id)}
                          aria-label={`Remove photo ${slotIdx + 1}`}
                          className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-night-deep/75 text-white"
                        >
                          {deletingPhotoId === photo.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <X className="size-3" />
                          )}
                        </button>
                      </div>
                    )
                  }

                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      disabled={uploadingPhoto || (slotIdx === 2 && photos.length < 1)}
                      onClick={triggerPhotoPicker}
                      className="flex h-full flex-col items-center justify-center gap-1 rounded-[16px] border border-dashed border-line bg-canvas text-ink-soft transition-colors hover:border-lavender/60 hover:text-plum-text disabled:opacity-45"
                    >
                      <ImagePlus className="size-4" aria-hidden="true" />
                      <span className="text-[10px] font-bold">Optional</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Extra thumbnails when 4-6 photos are uploaded + Add More button */}
            {photos.length >= 3 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {photos.slice(3).map((extra, idx) => (
                  <div
                    key={extra.id}
                    className="relative size-12 shrink-0 overflow-hidden rounded-xl border border-line"
                  >
                    <img src={extra.url} alt={`Moment ${idx + 4}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      disabled={deletingPhotoId === extra.id}
                      onClick={() => handleRemovePhoto(extra.id)}
                      aria-label={`Remove photo ${idx + 4}`}
                      className="absolute top-0.5 right-0.5 grid size-4.5 place-items-center rounded-full bg-night-deep/75 text-white"
                    >
                      <X className="size-2.5" />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={triggerPhotoPicker}
                    className="inline-flex h-12 shrink-0 items-center gap-1 rounded-xl border border-dashed border-lavender/60 bg-lavender/6 px-3 text-[11px] font-bold text-plum-text"
                  >
                    <ImagePlus className="size-3.5" aria-hidden="true" />
                    Add more
                  </button>
                )}
              </div>
            )}

            {photos.length >= 1 && (
              <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={useMainPhotoAsAvatar}
                  onChange={(e) => setUseMainPhotoAsAvatar(e.target.checked)}
                  className="size-4 accent-lavender"
                />
                Use my main photo as my profile avatar too
              </label>
            )}

            <div className="mt-1 flex gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center justify-center gap-1 rounded-full border border-line bg-canvas px-4 py-2.5 text-xs font-bold text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleNextFromStep2}
                className={cn(
                  'bg-brand-primary flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98]',
                  (photos.length < 1 || uploadingPhoto) && 'opacity-65',
                )}
              >
                Pick Your Interests
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.22 }}
            className="mt-3.5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-medium text-ink">What brings you to OchatLive?</h2>
                <p className="text-xs text-ink-soft">Pick 3 to 6 vibes — shown on your profile.</p>
              </div>
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-extrabold',
                  interests.length >= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-cream text-plum-text',
                )}
              >
                {interests.length}/6
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {OCHAT_INTEREST_OPTIONS.map((tag) => {
                const isSelected = interests.includes(tag)
                return (
                  <motion.button
                    key={tag}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    animate={{ scale: isSelected ? 1.03 : 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    onClick={() => toggleInterest(tag)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-bold transition-colors',
                      isSelected
                        ? 'border-lavender bg-lavender text-white shadow-xs'
                        : 'border-line bg-canvas text-ink hover:border-lavender/50',
                    )}
                  >
                    {tag}
                  </motion.button>
                )
              })}
            </div>

            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center justify-center gap-1 rounded-full border border-line bg-canvas px-4 py-2.5 text-xs font-bold text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={handleNextFromStep3}
                className="bg-brand-primary flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98]"
              >
                Continue
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 4 && (
          <motion.div
            key="step-4"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 flex flex-col items-center text-center"
          >
            <div className="relative flex items-center justify-center">
              {photos[0] && (
                <span className="size-16 overflow-hidden rounded-2xl border-2 border-lavender/50 shadow-card">
                  <img src={photos[0].url} alt="Your main moment" className="h-full w-full object-cover" />
                </span>
              )}
              <motion.div
                initial={{ scale: 0.7, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                className={cn(
                  'relative grid size-16 place-items-center rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-white shadow-lg',
                  photos[0] && '-ml-4 ring-4 ring-surface',
                )}
              >
                <Coins className="size-8 drop-shadow" aria-hidden="true" />
                <Sparkles className="absolute -top-1 -right-1 size-5 text-amber-300" aria-hidden="true" />
              </motion.div>
            </div>

            <h2 className="mt-3 font-serif text-2xl font-medium text-ink">You&apos;re All Set, {name.trim()}!</h2>
            <p className="mt-1 text-xs text-ink-soft">
              Your <strong className="text-ink">50 Free Gold Coins</strong>,{' '}
              <strong className="text-ink">{photos.length} Moment{photos.length > 1 ? 's' : ''}</strong> &amp;{' '}
              <strong className="text-ink">NEW</strong> badge are ready.
            </p>

            <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
              {interests.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-lavender-light/40 px-2.5 py-0.5 text-[10px] font-bold text-plum-text"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-5 flex w-full gap-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center justify-center gap-1 rounded-full border border-line bg-canvas px-4 py-2.5 text-xs font-bold text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="bg-brand-primary flex flex-1 items-center justify-center gap-2 rounded-full py-3 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                {saving ? 'Entering OchatLive...' : 'Claim 50 Coins & Enter'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
