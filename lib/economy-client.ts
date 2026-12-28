import { API_BASE_URL, getStoredAuthToken, type OChatWallet } from './auth-client'

export type CoinPackage = {
  id: number
  coins: number
  priceInr: number
}

export type CoinTransactionItem = {
  id: string
  kind: string
  amount: number
  balanceType: string
  createdAt: string
}

export const FALLBACK_COIN_PACKAGES: CoinPackage[] = [
  { id: 1, coins: 1000, priceInr: 99 },
  { id: 2, coins: 2500, priceInr: 199 },
  { id: 3, coins: 5000, priceInr: 299 },
  { id: 4, coins: 11000, priceInr: 499 },
  { id: 5, coins: 20000, priceInr: 749 },
  { id: 6, coins: 45000, priceInr: 1299 },
  { id: 7, coins: 75000, priceInr: 1599 },
  { id: 8, coins: 125000, priceInr: 2006 },
  { id: 9, coins: 250000, priceInr: 3012 },
  { id: 10, coins: 500000, priceInr: 4097 },
]

export async function fetchCoinPackages(signal?: AbortSignal): Promise<CoinPackage[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/economy/packages`, { signal })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !Array.isArray(data.packages)) {
    return FALLBACK_COIN_PACKAGES
  }
  return data.packages as CoinPackage[]
}

export async function createCoinOrder(packageId: number): Promise<{
  orderId: string
  providerOrderId: string
  mode: 'razorpay' | 'sandbox'
  razorpayKeyId?: string
  package: CoinPackage
}> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to buy Gold Coins')

  const res = await fetch(`${API_BASE_URL}/api/v1/economy/coins/order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ packageId }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not create coin order')
  }
  return data
}

export async function verifyCoinOrder(payload: {
  orderId: string
  providerPaymentId?: string
  signature?: string
}): Promise<{ ok: boolean; coinsAdded: number; wallet: OChatWallet | null }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to complete purchase')

  const res = await fetch(`${API_BASE_URL}/api/v1/economy/coins/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not verify coin purchase')
  }
  return data as { ok: boolean; coinsAdded: number; wallet: OChatWallet | null }
}

export async function fetchCoinHistory(signal?: AbortSignal): Promise<CoinTransactionItem[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to view coin history')

  const res = await fetch(`${API_BASE_URL}/api/v1/economy/coins/history`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not load coin history')
  }
  return Array.isArray(data.items) ? (data.items as CoinTransactionItem[]) : []
}
