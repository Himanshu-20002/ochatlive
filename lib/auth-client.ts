export type OChatUserProfile = {
  id: string
  numericId: number
  name: string
  email?: string | null
  avatarUrl?: string | null
  age?: number | null
  gender: 'BOY' | 'GIRL' | 'OTHER'
  isAdultVerified: boolean
  level: number
  xp: number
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

export function clearStoredAuthToken() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(TOKEN_STORAGE_KEY)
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
  return data
}

export async function fetchCurrentUser(): Promise<{ user: OChatUserProfile; wallet: OChatWallet | null } | null> {
  const token = getStoredAuthToken()
  if (!token) return null

  const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) return null
  return res.json()
}
