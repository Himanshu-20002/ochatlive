'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Coins, Crown, Flame, History, Loader2, Sparkles, X, Zap } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'

import {
  FALLBACK_COIN_PACKAGES,
  fetchCoinHistory,
  fetchCoinPackages,
  type CoinPackage,
  type CoinTransactionItem,
} from '@/lib/economy-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'

type CoinStoreDrawerProps = {
  open: boolean
  onClose: () => void
}

type PackTierMeta = {
  label: string
  badge?: string
  accent: 'pouch' | 'stash' | 'chest' | 'vault'
}

const BASE_RATE = 1000 / 99 // ~10.101 coins per INR

function getPackMeta(pkg: CoinPackage): PackTierMeta {
  if (pkg.coins >= 125000) {
    return {
      label: 'Emperor Vault',
      badge: pkg.id === 10 ? '👑 Best Value' : undefined,
      accent: 'vault',
    }
  }
  if (pkg.coins >= 20000) {
    return {
      label: 'Royal Chest',
      badge: pkg.id === 7 ? '⚡ Super Pack' : undefined,
      accent: 'chest',
    }
  }
  if (pkg.coins >= 5000) {
    return {
      label: 'Gold Stash',
      badge: pkg.id === 4 ? '🔥 Popular' : undefined,
      accent: 'stash',
    }
  }
  return {
    label: 'Coin Pouch',
    accent: 'pouch',
  }
}

function getMultiplierLabel(pkg: CoinPackage): string | null {
  const ratio = pkg.coins / pkg.priceInr / BASE_RATE
  if (ratio < 1.15) return null
  return `${ratio.toFixed(1)}x Value`
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`
}

function formatTxKind(kind: string): string {
  switch (kind) {
    case 'RECHARGE':
      return 'Coin Store Top-Up'
    case 'WELCOME_BONUS':
      return 'Welcome Bonus'
    case 'VIP_UPGRADE':
      return 'VIP Upgrade'
    case 'GIFT_SENT':
      return 'Gift Sent'
    case 'GIFT_EARNED':
      return 'Gift Earned'
    default:
      return kind.replace(/_/g, ' ')
  }
}

export function CoinStoreDrawer({ open, onClose }: CoinStoreDrawerProps) {
  const { user, wallet } = useDashboardSession()

  const [tab, setTab] = useState<'buy' | 'history'>('buy')
  const [packages, setPackages] = useState<CoinPackage[]>(FALLBACK_COIN_PACKAGES)
  const [selectedId, setSelectedId] = useState<number>(4) // Default to popular 11,000 pack
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [celebrationCoins, setCelebrationCoins] = useState<number | null>(null)
  const [comingSoon, setComingSoon] = useState(false)

  const [history, setHistory] = useState<CoinTransactionItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)

  const totalCoins = wallet ? wallet.purchasedGoldCoins + wallet.earnedGoldCoins : 0
  const selectedPkg = useMemo(
    () => packages.find((p) => p.id === selectedId) ?? packages[3] ?? packages[0],
    [packages, selectedId],
  )

  useEffect(() => {
    if (!open) {
      setError(null)
      setCelebrationCoins(null)
      setComingSoon(false)
      setTab('buy')
      setHistoryLoaded(false)
      return
    }
    const controller = new AbortController()
    void fetchCoinPackages(controller.signal).then((pkgs) => {
      if (!controller.signal.aborted && pkgs.length > 0) {
        setPackages(pkgs)
      }
    })
    return () => controller.abort()
  }, [open])

  useEffect(() => {
    if (!open || tab !== 'history' || historyLoaded) return
    const controller = new AbortController()
    setHistoryLoading(true)
    void fetchCoinHistory(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setHistory(items)
          setHistoryLoaded(true)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false)
      })
    return () => controller.abort()
  }, [open, tab, historyLoaded])

  const handleSelectPackage = useCallback((id: number) => {
    setSelectedId(id)
    setError(null)
    setCelebrationCoins(null)
    setComingSoon(false)
  }, [])

  const handlePurchase = () => {
    if (!selectedPkg || buying) return
    if (!user) {
      setError('Please sign in to purchase Gold Coins.')
      return
    }

    // Coin top-up checkout is coming soon; do not credit coins directly
    setComingSoon(true)
    setError(null)
    setCelebrationCoins(null)
  }

  if (!open) return null

  const vipGoalCoins = 1000
  const currentVipPct = Math.min(100, Math.round((totalCoins / vipGoalCoins) * 100))

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gold Coin Treasure Store"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:mx-auto md:max-w-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-line bg-surface text-ink shadow-2xl"
      >
        {/* Light Premium Coin Vault Header */}
        <div className="relative shrink-0 border-b border-line bg-gradient-to-br from-[#faf6ff] via-[#fffaf2] to-[#f3edff] px-4 pt-3 pb-3.5">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-ink/15" aria-hidden="true" />

          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-100/80 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                <Sparkles className="size-3 text-amber-600" aria-hidden="true" />
                GOLD COIN STORE
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="grid size-7 shrink-0 place-items-center self-center rounded-full bg-amber-100 text-amber-600">
                  <Coins className="size-4.5" aria-hidden="true" />
                </span>
                <span className="text-2xl font-black tracking-tight tabular-nums text-ink">
                  {totalCoins.toLocaleString('en-IN')}
                </span>
                <span className="text-xs font-bold text-ink-soft">Gold Coins</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close coin store"
              className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-soft shadow-xs transition-colors hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Accurate VIP Pro Milestone Progress (based on actual current balance) */}
          <div className="mt-3 rounded-2xl border border-line/80 bg-surface/90 px-3 py-2 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-ink">
                <Crown className="size-3 text-amber-500" aria-hidden="true" />
                {totalCoins >= vipGoalCoins ? 'VIP Pro Ready' : 'Progress to VIP Pro'}
              </span>
              <span className="tabular-nums text-ink-soft">
                {Math.min(totalCoins, vipGoalCoins).toLocaleString('en-IN')} / {vipGoalCoins.toLocaleString('en-IN')} ({currentVipPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-soft">
              <div
                style={{ width: `${currentVipPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 transition-[width] duration-300"
              />
            </div>
          </div>

          {/* Store Tabs */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-line/80 bg-surface-soft p-1">
            <button
              type="button"
              onClick={() => setTab('buy')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition-all',
                tab === 'buy'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-soft hover:text-ink',
              )}
            >
              <Coins className="size-3.5 text-amber-500" aria-hidden="true" />
              Treasure Packs
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition-all',
                tab === 'history'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-soft hover:text-ink',
              )}
            >
              <History className="size-3.5" aria-hidden="true" />
              Vault History
            </button>
          </div>
        </div>

        {/* Celebration Toast */}
        <AnimatePresence>
          {celebrationCoins !== null && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mx-4 mt-3 flex shrink-0 items-center gap-2 rounded-2xl border border-emerald-300/70 bg-emerald-50 px-3.5 py-2.5 text-xs font-extrabold text-emerald-800"
            >
              <CheckCircle2 className="size-4.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>+{celebrationCoins.toLocaleString('en-IN')} Gold Coins added to your balance!</span>
            </motion.div>
          )}
        </AnimatePresence>

        {comingSoon && (
          <p className="mx-4 mt-2.5 shrink-0 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-center text-xs font-bold text-amber-800">
            🚧 Coin purchases are Coming Soon! Online top-ups will open shortly.
          </p>
        )}

        {error && (
          <p className="mx-4 mt-2.5 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-canvas/55 px-4 pt-4 pb-4 [contain:layout_style]">
          {tab === 'buy' ? (
            <div className="grid grid-cols-2 gap-3">
              {packages.map((pkg) => (
                <CoinPackCard
                  key={pkg.id}
                  pkg={pkg}
                  selected={pkg.id === selectedId}
                  onSelect={handleSelectPackage}
                />
              ))}
            </div>
          ) : historyLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-ink-soft">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              <span>Loading vault history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center">
              <Coins className="mx-auto size-8 text-amber-400/70" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-ink">No transactions yet</p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Your coin top-ups and VIP upgrades will appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {history.map((tx) => {
                const isCredit = tx.amount >= 0
                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-xs"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-ink">{formatTxKind(tx.kind)}</p>
                      <p className="text-[10px] font-medium text-ink-soft">
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-black tabular-nums',
                        isCredit ? 'text-emerald-600' : 'text-rose-600',
                      )}
                    >
                      {isCredit ? '+' : ''}
                      {tx.amount.toLocaleString('en-IN')}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Sticky Gamified CTA Footer */}
        {tab === 'buy' && selectedPkg && (
          <div className="shrink-0 border-t border-line bg-surface px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),0.9rem)]">
            <button
              type="button"
              disabled={buying || comingSoon}
              onClick={() => void handlePurchase()}
              className={cn(
                'relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-full py-3 text-sm font-black tracking-wide text-white transition-transform active:scale-[0.98] disabled:opacity-80',
                comingSoon
                  ? 'bg-ink/75 shadow-none'
                  : 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 shadow-[0_8px_22px_rgba(245,158,11,0.35)] hover:brightness-105',
              )}
            >
              {!comingSoon && (
                <span
                  aria-hidden="true"
                  className="animate-fx-gold-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                />
              )}
              {buying ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="size-4 fill-white" aria-hidden="true" />
              )}
              <span className="relative tabular-nums">
                {comingSoon
                  ? 'Coming Soon'
                  : buying
                    ? 'Unlocking Coins...'
                    : `Unlock ${selectedPkg.coins.toLocaleString('en-IN')} Coins • ${formatInr(selectedPkg.priceInr)}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const CoinPackCard = memo(function CoinPackCard({
  pkg,
  selected,
  onSelect,
}: {
  pkg: CoinPackage
  selected: boolean
  onSelect: (id: number) => void
}) {
  const meta = getPackMeta(pkg)
  const multiplier = getMultiplierLabel(pkg)

  return (
    <button
      type="button"
      onClick={() => onSelect(pkg.id)}
      className={cn(
        'relative flex flex-col items-start justify-between rounded-2xl border p-3 text-left transition-transform active:scale-[0.97]',
        selected
          ? 'scale-[1.02] border-amber-400 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 shadow-[0_8px_20px_rgba(245,158,11,0.18)] ring-2 ring-amber-300/60'
          : meta.accent === 'vault'
            ? 'border-amber-300/70 bg-gradient-to-br from-amber-50/50 to-surface shadow-xs hover:border-amber-400'
            : 'border-line bg-surface shadow-xs hover:border-amber-300/70',
      )}
    >
      {meta.badge && (
        <span className="absolute -top-2.5 right-2.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[9px] font-black text-white shadow-xs">
          {meta.badge}
        </span>
      )}

      <div className="flex w-full items-center justify-between gap-1">
        <span className="text-[10px] font-extrabold tracking-wide text-ink-soft uppercase">
          {meta.label}
        </span>
        {multiplier && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-black text-emerald-700">
            <Flame className="size-2.5" aria-hidden="true" />
            {multiplier}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <span
          className={cn(
            'grid place-items-center rounded-xl bg-amber-100 text-amber-600',
            meta.accent === 'vault' ? 'size-8' : 'size-7',
          )}
        >
          <Coins className={meta.accent === 'vault' ? 'size-4.5' : 'size-4'} aria-hidden="true" />
        </span>
        <span className="text-base font-black tracking-tight tabular-nums text-ink">
          {pkg.coins.toLocaleString('en-IN')}
        </span>
      </div>

      <div className="mt-3 flex w-full items-center justify-between gap-2">
        <span
          className={cn(
            'rounded-full px-3 py-0.5 text-xs font-black tabular-nums',
            selected
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
              : 'border border-line bg-surface-soft text-ink',
          )}
        >
          {formatInr(pkg.priceInr)}
        </span>
        {selected && (
          <CheckCircle2 className="size-4 text-amber-500" aria-hidden="true" />
        )}
      </div>
    </button>
  )
})
