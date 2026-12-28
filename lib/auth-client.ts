export type OChatProfileMusic = {
  trackId: string
  title: string
  artist: string
  coverUrl: string
  previewUrl: string
  duration: number
}

export type OChatUserPhoto = {
  id: string
  url: string
  position: number
  likesCount: number
  likedByMe: boolean
  createdAt: string
}

export type OfficialTier = 'NONE' | 'INTERNAL' | 'EXTERNAL'

export type OChatUserProfile = {
  id: string
  numericId: number
  name: string
  email?: string | null
  avatarUrl?: string | null
  age?: number | null
  gender: 'BOY' | 'GIRL' | 'OTHER'
  bio?: string | null
  zone?: string | null
  interests?: string[]
  photos?: OChatUserPhoto[]
  profileMusic?: OChatProfileMusic | null
  subscriptionTier?: string
  officialTier?: OfficialTier
  isHost?: boolean
  isAdultVerified: boolean
  level: number
  xp: number
  followingCount?: number
  followersCount?: number
  visitorsCount?: number
  lastVisitorsSeenAt?: string | null
  createdAt?: string
  isNewUser?: boolean
}

export type OChatWallet = {
  purchasedGoldCoins: number
  earnedGoldCoins: number
  crowns: number
}

export type AuthResponse = {
  user: OChatUserProfile
  wallet: OChatWallet | null
  needsOnboarding: boolean
  accessToken: string
}

export type SavedProfileEntry = {
  userId: string
  name: string
  avatarUrl: string | null
  zone: string
  level: number
  email?: string | null
  accessToken: string
  savedAt: number
  expiresAt: number
}

const TOKEN_STORAGE_KEY = 'ochat_access_token'
const SESSION_STORAGE_KEY = 'ochat_session_cache'
const SAVED_PROFILES_KEY = 'ochat_saved_profiles_v1'
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000
const MAX_SAVED_PROFILES = 3

const LOCAL_HOST_RE = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0)$/i

function resolveApiBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '')
  if (configured) {
    if (/^https?:\/\//i.test(configured)) return configured
    return `https://${configured}`
  }

  // Only fall back to localhost:4000 during local development — NEVER on a public HTTPS site,
  // because hitting localhost from HTTPS triggers Chrome's scary "access other apps on this device" prompt.
  if (typeof window !== 'undefined' && !LOCAL_HOST_RE.test(window.location.hostname)) {
    return ''
  }
  return 'http://localhost:4000'
}

export const API_BASE_URL = resolveApiBaseUrl()

if (typeof window !== 'undefined' && !API_BASE_URL) {
  console.warn(
    '[ochat] NEXT_PUBLIC_API_URL is not configured for this environment; backend API requests will fail.',
  )
}

export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredAuthToken(token: string) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function getCachedSession(): { user: OChatUserProfile; wallet: OChatWallet | null } | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as { user: OChatUserProfile; wallet: OChatWallet | null }) : null
  } catch {
    return null
  }
}

export function setCachedSession(session: { user: OChatUserProfile; wallet: OChatWallet | null }) {
  if (typeof window === 'undefined') return
  try {
    // Strip heavy inline base64 data URLs from cached photos & music so localStorage never hits 5MB quota
    const lightweightUser: OChatUserProfile = {
      ...session.user,
      photos: session.user.photos?.map((photo) => ({
        ...photo,
        url: photo.url.startsWith('data:') ? '' : photo.url,
      })),
      profileMusic: session.user.profileMusic
        ? {
            ...session.user.profileMusic,
            previewUrl: session.user.profileMusic.previewUrl.startsWith('data:')
              ? ''
              : session.user.profileMusic.previewUrl,
          }
        : session.user.profileMusic,
    }
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ user: lightweightUser, wallet: session.wallet }),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAuthToken() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  window.localStorage.removeItem(SESSION_STORAGE_KEY)
}

function writeSavedProfiles(entries: SavedProfileEntry[]) {
  if (typeof window === 'undefined') return
  const payload = JSON.stringify(entries.slice(0, MAX_SAVED_PROFILES))
  try {
    window.localStorage.setItem(SAVED_PROFILES_KEY, payload)
  } catch {
    // Free up space from heavy session cache if needed and retry once
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY)
      window.localStorage.setItem(SAVED_PROFILES_KEY, payload)
    } catch {
      // Ignore if storage is completely unavailable
    }
  }
}

export function getSavedProfiles(): SavedProfileEntry[] {
  if (typeof window === 'undefined') return []
  let valid: SavedProfileEntry[] = []
  try {
    const raw = window.localStorage.getItem(SAVED_PROFILES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as SavedProfileEntry[]
      if (Array.isArray(parsed)) {
        const now = Date.now()
        valid = parsed.filter(
          (entry) =>
            entry &&
            typeof entry.userId === 'string' &&
            typeof entry.accessToken === 'string' &&
            typeof entry.expiresAt === 'number' &&
            entry.expiresAt > now,
        )
        if (valid.length !== parsed.length) {
          writeSavedProfiles(valid)
        }
      }
    }
  } catch {
    valid = []
  }

  // Auto-migrate an active cached session into the 1-year vault if missing
  const activeToken = getStoredAuthToken()
  const cached = getCachedSession()
  if (activeToken && cached?.user?.id && !valid.some((p) => p.userId === cached.user.id)) {
    const now = Date.now()
    const migrated: SavedProfileEntry = {
      userId: cached.user.id,
      name: cached.user.name,
      avatarUrl:
        cached.user.avatarUrl && !cached.user.avatarUrl.startsWith('data:')
          ? cached.user.avatarUrl
          : null,
      zone: cached.user.zone?.trim() || 'Love Zone',
      level: cached.user.level ?? 1,
      email: cached.user.email ?? null,
      accessToken: activeToken,
      savedAt: now,
      expiresAt: now + ONE_YEAR_MS,
    }
    valid = [migrated, ...valid].slice(0, MAX_SAVED_PROFILES)
    writeSavedProfiles(valid)
  }

  return valid
}

export function saveProfileToVault(user: OChatUserProfile, accessToken: string) {
  if (typeof window === 'undefined' || !user?.id || !accessToken) return
  const now = Date.now()
  const existing = getSavedProfiles().filter((entry) => entry.userId !== user.id)
  const safeAvatar =
    user.avatarUrl && user.avatarUrl.length < 20_000 ? user.avatarUrl : null
  const nextEntry: SavedProfileEntry = {
    userId: user.id,
    name: user.name,
    avatarUrl: safeAvatar,
    zone: user.zone?.trim() || 'Love Zone',
    level: user.level ?? 1,
    email: user.email ?? null,
    accessToken,
    savedAt: now,
    expiresAt: now + ONE_YEAR_MS,
  }
  writeSavedProfiles([nextEntry, ...existing])
}

export function syncSavedProfileMeta(user: OChatUserProfile) {
  if (typeof window === 'undefined' || !user?.id) return
  const token = getStoredAuthToken()
  if (token) {
    saveProfileToVault(user, token)
    return
  }
  const existing = getSavedProfiles()
  const idx = existing.findIndex((entry) => entry.userId === user.id)
  if (idx === -1) return
  existing[idx] = {
    ...existing[idx],
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    zone: user.zone?.trim() || existing[idx].zone,
    level: user.level ?? existing[idx].level,
  }
  writeSavedProfiles(existing)
}

export function removeSavedProfile(userId: string): SavedProfileEntry[] {
  const next = getSavedProfiles().filter((entry) => entry.userId !== userId)
  writeSavedProfiles(next)
  return next
}

export type ResumeSavedProfileResult =
  | { status: 'ok'; user: OChatUserProfile; wallet: OChatWallet | null; needsOnboarding: boolean }
  | { status: 'expired' }
  | { status: 'network_error' }

export async function resumeSavedProfile(userId: string): Promise<ResumeSavedProfileResult> {
  const entry = getSavedProfiles().find((p) => p.userId === userId)
  if (!entry) return { status: 'expired' }

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${entry.accessToken}` },
    })

    if (res.status === 401 || res.status === 404) {
      removeSavedProfile(userId)
      clearStoredAuthToken()
      return { status: 'expired' }
    }

    if (!res.ok) {
      return { status: 'network_error' }
    }

    const data = await res.json()
    const activeToken =
      typeof data.refreshedToken === 'string' ? data.refreshedToken : entry.accessToken
    setStoredAuthToken(activeToken)
    setCachedSession({ user: data.user, wallet: data.wallet ?? null })
    saveProfileToVault(data.user, activeToken)

    return {
      status: 'ok',
      user: data.user,
      wallet: data.wallet ?? null,
      needsOnboarding: !data.user.isAdultVerified || (data.user.photos?.length ?? 0) === 0,
    }
  } catch {
    // Keep profile in vault on temporary offline / server cold-start errors
    return { status: 'network_error' }
  }
}

export async function signInWithGoogleIdToken(idToken: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Google sign-in failed')
  }

  setStoredAuthToken(data.accessToken)
  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  saveProfileToVault(data.user, data.accessToken)
  return data
}

export async function completeGoogleRedirectSignIn(): Promise<AuthResponse> {
  const res = await fetch('/api/auth/google/callback', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.accessToken || !data.user) {
    throw new Error(data.message ?? data.error ?? 'Google sign-in could not be completed')
  }

  setStoredAuthToken(data.accessToken)
  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  saveProfileToVault(data.user, data.accessToken)
  return data as AuthResponse
}

export async function completeOnboarding(payload: {
  age: number
  gender: 'BOY' | 'GIRL' | 'OTHER'
  name?: string
  avatarUrl?: string
  zone?: string
  interests?: string[]
}): Promise<Omit<AuthResponse, 'accessToken'>> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Missing session token')

  const res = await fetch(`${API_BASE_URL}/api/v1/auth/onboarding`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Onboarding failed')
  }

  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  syncSavedProfileMeta(data.user)
  return data
}

export async function updateUserProfile(payload: {
  name?: string
  bio?: string
  avatarUrl?: string
  zone?: string
  interests?: string[]
}): Promise<{ user: OChatUserProfile; wallet: OChatWallet | null }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to edit your profile')

  const res = await fetch(`${API_BASE_URL}/api/v1/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not update profile')
  }

  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  syncSavedProfileMeta(data.user)
  return data
}

export function resolveAvatarUrl(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null
  if (avatarUrl.startsWith('/api/')) {
    return `${API_BASE_URL}${avatarUrl}`
  }
  return avatarUrl
}

export async function uploadUserAvatar(
  file: File,
): Promise<{ user: OChatUserProfile; wallet: OChatWallet | null; avatarUrl: string; chargedCoins: number }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to upload a profile picture')

  const form = new FormData()
  form.append('file', file)

  const res = await fetch(`${API_BASE_URL}/api/v1/users/me/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not upload profile picture')
  }

  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  syncSavedProfileMeta(data.user)
  return data
}

export async function fetchCurrentUser(): Promise<{ user: OChatUserProfile; wallet: OChatWallet | null } | null> {
  const token = getStoredAuthToken()
  if (!token) return null

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch {
    // Keep cached session intact if backend is temporarily unreachable/restarting
    return null
  }
  if (res.status === 401 || res.status === 404) {
    const cached = getCachedSession()
    if (cached?.user?.id) {
      removeSavedProfile(cached.user.id)
    }
    clearStoredAuthToken()
    return null
  }
  if (!res.ok) return null

  const data = await res.json()
  const activeToken = typeof data.refreshedToken === 'string' ? data.refreshedToken : token
  if (data.refreshedToken) {
    setStoredAuthToken(data.refreshedToken)
  }
  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  saveProfileToVault(data.user, activeToken)
  return data
}

export async function deleteMyAccount(): Promise<void> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to delete your account')

  const cached = getCachedSession()
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not delete account')
  }
  if (cached?.user?.id) {
    removeSavedProfile(cached.user.id)
  }
  clearStoredAuthToken()
}

export async function fetchMyPhotos(): Promise<OChatUserPhoto[]> {
  const token = getStoredAuthToken()
  if (!token) return []

  const res = await fetch(`${API_BASE_URL}/api/v1/photos/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not load photos')
  }
  return (data.photos ?? []) as OChatUserPhoto[]
}

async function compressImageForUpload(file: File, maxDim = 1280, quality = 0.82): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality),
    )
    if (!blob || blob.size >= file.size) return file
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'photo'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } catch {
    return file
  }
}

export async function uploadProfilePhoto(file: File): Promise<OChatUserPhoto> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to upload photos')

  const optimized = await compressImageForUpload(file)
  const formData = new FormData()
  formData.append('file', optimized)

  const res = await fetch(`${API_BASE_URL}/api/v1/photos/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Photo upload failed')
  }
  return data.photo as OChatUserPhoto
}

export async function deleteProfilePhoto(photoId: string): Promise<OChatUserPhoto[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to manage photos')

  const res = await fetch(`${API_BASE_URL}/api/v1/photos/${encodeURIComponent(photoId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not delete photo')
  }
  return (data.photos ?? []) as OChatUserPhoto[]
}

export async function reorderProfilePhotos(photoIds: string[]): Promise<OChatUserPhoto[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to reorder photos')

  const res = await fetch(`${API_BASE_URL}/api/v1/photos/reorder`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ photoIds }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not reorder photos')
  }
  return (data.photos ?? []) as OChatUserPhoto[]
}

export async function togglePhotoLike(photoId: string): Promise<OChatUserPhoto> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to like photos')

  const res = await fetch(`${API_BASE_URL}/api/v1/photos/${encodeURIComponent(photoId)}/like`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not update like')
  }
  return data.photo as OChatUserPhoto
}

export async function searchProfileMusic(query: string): Promise<OChatProfileMusic[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to search music')

  const res = await fetch(`${API_BASE_URL}/api/v1/music/search?q=${encodeURIComponent(query)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Music search failed')
  }
  return (data.tracks ?? []) as OChatProfileMusic[]
}

export async function saveProfileMusic(track: OChatProfileMusic): Promise<OChatProfileMusic> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to save your profile song')

  const res = await fetch(`${API_BASE_URL}/api/v1/music/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(track),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not save profile song')
  }
  return data.profileMusic as OChatProfileMusic
}

export async function uploadProfileMusic(
  file: File,
  meta?: { title?: string; artist?: string },
): Promise<OChatProfileMusic> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to upload music')

  const formData = new FormData()
  formData.append('file', file)
  if (meta?.title?.trim()) formData.append('title', meta.title.trim())
  if (meta?.artist?.trim()) formData.append('artist', meta.artist.trim())

  const res = await fetch(`${API_BASE_URL}/api/v1/music/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not upload audio track')
  }
  return data.profileMusic as OChatProfileMusic
}

export async function removeProfileMusic(): Promise<void> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to remove your profile song')

  const res = await fetch(`${API_BASE_URL}/api/v1/music/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not remove profile song')
  }
}
