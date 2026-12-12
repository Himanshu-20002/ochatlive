export type OChatUserProfile = {
  id: string
  numericId: number
  name: string
  email?: string | null
  avatarUrl?: string | null
  age?: number | null
  gender: 'BOY' | 'GIRL' | 'OTHER'
  bio?: string | null
  subscriptionTier?: string
  isAdultVerified: boolean
  level: number
  xp: number
  followingCount?: number
  followersCount?: number
  visitorsCount?: number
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

const TOKEN_STORAGE_KEY = 'ochat_access_token'
const SESSION_STORAGE_KEY = 'ochat_session_cache'

function resolveApiBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').trim().replace(/\/+$/, '')
  if (!raw) return 'http://localhost:4000'
  if (/^https?:\/\//i.test(raw)) return raw
  return `https://${raw}`
}

const API_BASE_URL = resolveApiBaseUrl()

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
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAuthToken() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  window.localStorage.removeItem(SESSION_STORAGE_KEY)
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
  return data
}

export async function completeOnboarding(payload: {
  age: number
  gender: 'BOY' | 'GIRL' | 'OTHER'
  name?: string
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
  return data
}

export async function updateUserProfile(payload: {
  name?: string
  bio?: string
  gender?: 'BOY' | 'GIRL' | 'OTHER'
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
  return data
}

export async function fetchCurrentUser(): Promise<{ user: OChatUserProfile; wallet: OChatWallet | null } | null> {
  const token = getStoredAuthToken()
  if (!token) return null

  const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401 || res.status === 404) {
    clearStoredAuthToken()
    return null
  }
  if (!res.ok) return null

  const data = await res.json()
  setCachedSession({ user: data.user, wallet: data.wallet ?? null })
  return data
}
