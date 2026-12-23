'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, CircleDollarSign, Crown, Loader2, Sparkles, X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { VIP_PLAN_OPTIONS, upgradeVipTier, type VipTierId } from '@/lib/users-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'

type VipUpgradeDrawerProps = {
  open: boolean
  onClose: () => void
}

const TIER_RANK: Record<string, number> = {
  FREE: 0,
  BASIC: 1,
  PREMIUM: 2,
  VIP_PRO: 3,
}

const TIER_LABEL: Record<string, string> = {
  FREE: 'Free Member',
  BASIC: 'Basic VIP',
  PREMIUM: 'Premium VIP',
  VIP_PRO: 'VIP Pro',
}

export function VipUpgradeDrawer({ open, onClose }: VipUpgradeDrawerProps) {
  const { user, wallet, isGuest, updateSubscriptionTier } = useDashboardSession()
  const [mounted, setMounted] = useState(false)

  const currentTier = user?.subscriptionTier ?? 'FREE'
  const currentRank = TIER_RANK[currentTier] ?? 0
  const isMaxTier = currentRank >= 3
  const spendableCoins = wallet?.purchasedGoldCoins ?? 0

  const defaultSelection: VipTierId =
    currentRank === 0 ? 'PREMIUM' : currentRank === 1 ? 'PREMIUM' : 'VIP_PRO'

  const [selectedTier, setSelectedTier] = useState<VipTierId>(defaultSelection)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    setSelectedTier(currentRank === 0 ? 'PREMIUM' : currentRank === 1 ? 'PREMIUM' : 'VIP_PRO')
    setError(null)
    setSuccessMsg(null)
  }, [open, currentRank])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  const selectedPlan = VIP_PLAN_OPTIONS.find((p) => p.id === selectedTier) ?? VIP_PLAN_OPTIONS[1]
  const canAfford = spendableCoins >= selectedPlan.coinCost
  const coinsShort = Math.max(0, selectedPlan.coinCost - spendableCoins)

  const handleUpgrade = async () => {
    if (isGuest || isMaxTier || submitting) return
    if (selectedPlan.rank <= currentRank) return
    if (!canAfford) {
      setError(`You need ${coinsShort} more Gold Coins to unlock ${selectedPlan.name}.`)
      return
    }

    setSubmitting(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await upgradeVipTier(selectedTier)
      updateSubscriptionTier(res.subscriptionTier, res.wallet)
      setSuccessMsg(`Welcome to ${TIER_LABEL[res.subscriptionTier] ?? res.subscriptionTier}! Your VIP perks are now active.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete VIP upgrade')
    } finally {
      setSubmitting(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vip-upgrade-title"
          className="fixed inset-0 z-[90] flex items-end justify-center"
        >
          <motion.button
            type="button"
            aria-label="Close VIP upgrade sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-night-deep/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            className="relative z-10 flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-line bg-surface shadow-2xl"
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-line" />
            </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-5 pt-2 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-night-deep via-plum to-amber-500 text-amber-200 shadow-sm">
                  <Crown className="size-5 fill-amber-300 text-amber-300" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="vip-upgrade-title" className="font-serif text-lg font-bold tracking-tight text-ink">
                    Upgrade to Royal VIP
                  </h2>
                  <p className="text-[11px] font-medium text-ink-soft">
                    Current tier: <strong className="text-plum-text">{TIER_LABEL[currentTier] ?? currentTier}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-canvas text-ink-soft transition-colors hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Wallet balance strip */}
            <div className="mx-5 mb-3 flex items-center justify-between rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <CircleDollarSign className="size-4 fill-amber-300 text-amber-600" aria-hidden="true" />
                <span>Your Gold Coins</span>
              </div>
              <span className="text-sm font-extrabold text-amber-900">{spendableCoins.toLocaleString()} Coins</span>
            </div>

            {/* Scrollable plans */}
            <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pb-4">
              {error && (
                <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                  {error}
                </p>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
                >
                  <Sparkles className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{successMsg}</span>
                </div>
              )}

              {VIP_PLAN_OPTIONS.map((plan) => {
                const isActive = plan.rank === currentRank
                const isIncluded = plan.rank < currentRank
                const isLocked = isActive || isIncluded
                const isSelected = !isLocked && selectedTier === plan.id

                return (
                  <button
                    key={plan.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      setSelectedTier(plan.id)
                      setError(null)
                    }}
                    className={cn(
                      'relative w-full rounded-[20px] border p-3.5 text-left transition-all',
                      isLocked
                        ? 'cursor-default border-emerald-200/80 bg-emerald-50/40 opacity-85'
                        : isSelected
                          ? 'border-amber-400 bg-gradient-to-br from-amber-50/90 via-surface to-lavender-light/25 shadow-sm ring-1 ring-amber-400/50'
                          : 'border-line bg-canvas/55 hover:border-lavender/50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-extrabold text-ink">{plan.name}</span>
                        {plan.popular && !isLocked && (
                          <span className="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-600 px-2 py-0.5 text-[9px] font-black tracking-wider text-white uppercase">
                            Most Popular
                          </span>
                        )}
                        {isActive && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-black tracking-wider text-white uppercase">
                            Active
                          </span>
                        )}
                        {isIncluded && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800 uppercase">
                            Included
                          </span>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-xs font-black text-amber-700">{plan.coinCost.toLocaleString()} Coins</p>
                        <p className="text-[10px] font-medium text-ink-soft">₹{plan.priceInr}/mo</p>
                      </div>
                    </div>

                    <ul className="mt-2 space-y-1">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
                          <Check className="size-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                )
              })}
            </div>

            {/* Footer CTA */}
            <div className="border-t border-line bg-surface px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
              {isGuest ? (
                <Link
                  href="/signup"
                  onClick={onClose}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-night-deep via-plum to-amber-600 py-3 text-xs font-extrabold text-amber-100 shadow-card transition-transform active:scale-[0.98]"
                >
                  <Crown className="size-4 fill-amber-300 text-amber-300" aria-hidden="true" />
                  Sign in to unlock Royal VIP
                </Link>
              ) : isMaxTier ? (
                <div className="flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 py-3 text-xs font-extrabold text-emerald-800">
                  <Crown className="size-4 fill-amber-400 text-amber-500" aria-hidden="true" />
                  You already have VIP Pro Active
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting || selectedPlan.rank <= currentRank}
                  onClick={() => void handleUpgrade()}
                  className={cn(
                    'flex w-full items-center justify-center gap-2 rounded-full py-3 text-xs font-extrabold shadow-card transition-transform active:scale-[0.98] disabled:opacity-60',
                    canAfford
                      ? 'bg-gradient-to-r from-night-deep via-plum to-amber-600 text-amber-100'
                      : 'border border-amber-300 bg-amber-50 text-amber-900',
                  )}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Upgrading...
                    </>
                  ) : canAfford ? (
                    <>
                      <Crown className="size-4 fill-amber-300 text-amber-300" aria-hidden="true" />
                      Upgrade to {selectedPlan.name} · {selectedPlan.coinCost.toLocaleString()} Coins
                    </>
                  ) : (
                    <>
                      <CircleDollarSign className="size-4 text-amber-600" aria-hidden="true" />
                      Need {coinsShort.toLocaleString()} more Gold Coins
                    </>
                  )}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
