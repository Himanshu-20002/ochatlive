'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  CircleDollarSign,
  Crown,
  Flame,
  Gift,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  Music2,
  Sparkles,
  Target,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import {
  claimDailyCheckIn,
  claimMissionReward,
  type DailyMissionItem,
  type DailyMissionsState,
  fetchDailyMissions,
} from '@/lib/missions-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'

function MissionIcon({ icon }: { icon: DailyMissionItem['icon'] }) {
  switch (icon) {
    case 'chat':
      return <MessageCircle className="size-4.5 text-lavender" aria-hidden="true" />
    case 'story':
      return <Sparkles className="size-4.5 text-fuchsia-500" aria-hidden="true" />
    case 'gift':
      return <Gift className="size-4.5 text-rose-500" aria-hidden="true" />
    case 'music':
      return <Music2 className="size-4.5 text-purple-600" aria-hidden="true" />
  }
}

export function DashboardMissions() {
  const { syncRewards } = useDashboardSession()
  const [data, setData] = useState<DailyMissionsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [claimingKey, setClaimingKey] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [celebration, setCelebration] = useState<{
    coins: number
    xp: number
    crowns: number
    leveledUp: boolean
    level: number
  } | null>(null)

  useEffect(() => {
    let active = true
    fetchDailyMissions()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setErrorText(err instanceof Error ? err.message : 'Could not load missions')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const showCelebration = (payload: {
    coins: number
    xp: number
    crowns: number
    leveledUp: boolean
    level: number
  }) => {
    setCelebration(payload)
    window.setTimeout(() => {
      setCelebration((prev) => (prev === payload ? null : prev))
    }, 3000)
  }

  const handleCheckIn = async () => {
    if (!data || data.checkedInToday || claimingKey) return
    setClaimingKey('daily-checkin')
    setErrorText(null)
    try {
      const res = await claimDailyCheckIn()
      setData(res.daily)
      syncRewards({ wallet: res.wallet, xp: res.xp, level: res.level })
      showCelebration({
        coins: res.reward.coins,
        xp: res.reward.xp,
        crowns: res.reward.crowns,
        leveledUp: res.leveledUp,
        level: res.level,
      })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not claim reward')
    } finally {
      setClaimingKey(null)
    }
  }

  const handleClaimMission = async (key: string) => {
    if (claimingKey) return
    setClaimingKey(key)
    setErrorText(null)
    try {
      const res = await claimMissionReward(key)
      setData(res.daily)
      syncRewards({ wallet: res.wallet, xp: res.xp, level: res.level })
      showCelebration({
        coins: res.reward.coins,
        xp: res.reward.xp,
        crowns: res.reward.crowns,
        leveledUp: res.leveledUp,
        level: res.level,
      })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not claim mission reward')
    } finally {
      setClaimingKey(null)
    }
  }

  const xpIntoLevel = (data?.xp ?? 0) % 100

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col bg-[#f5effb] pb-10">
      {/* Floating Reward / Level-Up Toast */}
      <AnimatePresence>
        {celebration && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.92 }}
            className="fixed inset-x-0 top-5 z-50 mx-auto flex w-fit items-center gap-2 rounded-full border border-amber-300/80 bg-linear-to-r from-[#2e1a4a] via-[#5c2c84] to-[#c94a8b] px-4 py-2 text-xs font-extrabold text-white shadow-xl"
          >
            <Sparkles className="size-4 text-amber-300" aria-hidden="true" />
            <span>
              +{celebration.coins} Coins · +{celebration.xp} XP
              {celebration.crowns > 0 ? ` · +${celebration.crowns} 👑` : ''}
            </span>
            {celebration.leveledUp && (
              <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-[#2b1748]">
                LEVEL UP! Lv.{celebration.level}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Velvet Purple Hero + Daily Streak + Login Reward */}
      <section className="relative overflow-hidden bg-linear-to-b from-[#23103d] via-[#4a2070] to-[#8759b2] px-4 pt-[max(env(safe-area-inset-top),0.9rem)] pb-7 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 size-52 rounded-full bg-pink-500/25 blur-3xl"
        />

        {/* Top Bar */}
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/dashboard/profile"
            aria-label="Back to profile"
            className="grid size-9 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20"
          >
            <ArrowLeft className="size-4.5" />
          </Link>
          <span className="text-sm font-extrabold tracking-wide text-white">Daily Reward</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 backdrop-blur-xs">
            <Crown className="size-3 fill-amber-300 text-amber-300" aria-hidden="true" />
            Lv.{data?.level ?? 1}
          </span>
        </div>

        {/* Hero Copy + Glowing Heart Gift Box */}
        <div className="relative z-10 mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5">
              <span className="grid size-5 place-items-center rounded-full bg-linear-to-br from-rose-400 to-purple-500">
                <Heart className="size-2.5 fill-white text-white" aria-hidden="true" />
              </span>
              <span className="text-xs font-extrabold tracking-tight text-purple-100">OchatLive</span>
            </div>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">Daily Reward</h1>
            <p className="mt-0.5 text-xs leading-snug text-purple-100/85">
              Login daily, complete tasks &amp; earn Coins, Crowns &amp; XP!
            </p>
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-2.5 py-1 text-[10px] font-bold text-purple-50 backdrop-blur-xs">
              <Calendar className="size-3 text-pink-200" aria-hidden="true" />
              Resets daily at 12:00 AM IST
            </div>
          </div>

          {/* Glowing Animated Gift Centerpiece */}
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="relative grid size-24 shrink-0 place-items-center"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-linear-to-tr from-pink-500/45 via-fuchsia-400/35 to-amber-300/45 blur-xl"
            />
            <span className="relative grid size-20 place-items-center rounded-3xl border border-white/35 bg-linear-to-br from-pink-400/35 via-purple-400/30 to-amber-300/30 shadow-xl backdrop-blur-md">
              <Gift className="size-10 text-amber-200 drop-shadow" aria-hidden="true" />
              <Heart className="absolute -top-2 -right-2 size-5 fill-rose-400 text-rose-200 drop-shadow" />
            </span>
          </motion.div>
        </div>

        {/* Live XP Progress Bar */}
        <div className="relative z-10 mt-3.5 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-xs">
          <div className="flex items-center justify-between text-[10px] font-bold text-purple-100">
            <span>Level {data?.level ?? 1} Progress</span>
            <span className="tabular-nums">{xpIntoLevel} / 100 XP</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
            <motion.div
              initial={false}
              animate={{ width: `${xpIntoLevel}%` }}
              transition={{ type: 'spring', stiffness: 200, damping: 24 }}
              className="h-full rounded-full bg-linear-to-r from-amber-300 via-pink-400 to-fuchsia-300"
            />
          </div>
        </div>

        {/* 7-Day Daily Streak Card */}
        <div className="relative z-10 mt-4 rounded-[22px] border border-white/20 bg-white/12 p-3.5 shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
              <Flame className="size-4 fill-amber-400 text-amber-300" aria-hidden="true" />
              Daily Streak
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200 tabular-nums">
              <Flame className="size-3 fill-amber-300 text-amber-300" aria-hidden="true" />
              {data?.streakDays ?? 0} {data?.streakDays === 1 ? 'Day' : 'Days'}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {(data?.streakCalendar ?? []).map((item) => {
              const isDay7 = item.day === 7
              return (
                <div key={item.day} className="flex flex-col items-center gap-1">
                  <div
                    className={cn(
                      'relative grid aspect-square w-full place-items-center rounded-xl border transition-all',
                      item.status === 'claimed'
                        ? 'border-fuchsia-300/70 bg-linear-to-br from-fuchsia-400 to-purple-500 text-white shadow-xs'
                        : item.status === 'today'
                          ? 'scale-105 border-amber-300 bg-linear-to-br from-rose-400 via-pink-500 to-amber-400 text-white shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                          : isDay7
                            ? 'border-amber-300/70 bg-amber-400/25 text-amber-200'
                            : 'border-white/15 bg-white/10 text-white/55',
                    )}
                  >
                    {item.status === 'claimed' ? (
                      <Check className="size-4 stroke-[3]" />
                    ) : isDay7 ? (
                      <Crown className="size-4 fill-amber-300 text-amber-200" />
                    ) : item.status === 'today' ? (
                      <Gift className="size-4" />
                    ) : (
                      <Lock className="size-3.5" />
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-[9.5px] font-bold',
                      item.status === 'today' ? 'text-amber-200' : 'text-purple-100/80',
                    )}
                  >
                    Day {item.day}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Today's Login Reward Card */}
        <div className="relative z-10 mt-3.5 flex items-center justify-between gap-3 rounded-[22px] border border-white/40 bg-linear-to-r from-[#f7e8ff] via-[#fce7f3] to-[#fef3c7] px-3.5 py-3 text-ink shadow-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-amber-300 to-amber-500 text-white shadow-sm">
              <CircleDollarSign className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-plum-text">Today&apos;s Login Reward</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-black text-ink">
                <span className="text-amber-700">+{data?.todayReward.coins ?? 10} Coins</span>
                <span className="text-xs font-extrabold text-purple-600">
                  +{data?.todayReward.xp ?? 10} XP
                </span>
                {(data?.todayReward.crowns ?? 0) > 0 && (
                  <span className="text-xs font-extrabold text-amber-600">+1 👑</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading || Boolean(data?.checkedInToday) || claimingKey !== null}
            onClick={handleCheckIn}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold shadow-sm transition-transform active:scale-95 disabled:opacity-70',
              data?.checkedInToday
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-linear-to-r from-rose-500 via-pink-500 to-purple-600 text-white',
            )}
          >
            {claimingKey === 'daily-checkin' ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : data?.checkedInToday ? (
              <>
                <Check className="size-3.5 stroke-[3]" />
                Claimed
              </>
            ) : (
              <>
                <Gift className="size-3.5" />
                Claim
              </>
            )}
          </button>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-b from-transparent to-[#f5effb]"
        />
      </section>

      {/* Daily Missions Card */}
      <section className="relative z-10 -mt-1 px-3.5">
        {errorText && (
          <p role="alert" className="mb-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
            {errorText}
          </p>
        )}

        <div className="rounded-[26px] border border-line bg-surface p-4 shadow-card">
          {/* Header + Completion Bonus Chest */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-ink">
                <Target className="size-4.5 text-rose-500" aria-hidden="true" />
                Daily Missions
                <span className="text-xs font-bold text-ink-soft tabular-nums">
                  ({data?.completedCount ?? 0}/{data?.totalMissions ?? 4})
                </span>
              </h2>
              <p className="text-[11px] text-ink-soft">Complete all 4 to unlock the bonus chest!</p>
            </div>

            <button
              type="button"
              disabled={
                !data?.completionBonus.unlocked ||
                data.completionBonus.claimed ||
                claimingKey !== null
              }
              onClick={() => handleClaimMission('completion-bonus')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-left transition-all active:scale-95',
                data?.completionBonus.claimed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : data?.completionBonus.unlocked
                    ? 'animate-pulse border-amber-400 bg-linear-to-r from-amber-300 via-amber-400 to-rose-400 text-[#2b1748] shadow-md'
                    : 'border-amber-200/80 bg-cream/70 text-ink',
              )}
            >
              <Gift className="size-4 shrink-0 text-rose-500" aria-hidden="true" />
              <div>
                <span className="block text-[9.5px] leading-tight font-bold opacity-80">
                  {data?.completionBonus.claimed
                    ? 'Bonus Claimed'
                    : data?.completionBonus.unlocked
                      ? 'Tap to Open!'
                      : 'Completion Bonus'}
                </span>
                <span className="block text-[11px] leading-tight font-black">
                  +{data?.completionBonus.coins ?? 30} Coins · +1 👑
                </span>
              </div>
            </button>
          </div>

          {/* Missions List */}
          {loading ? (
            <div className="mt-4 flex flex-col gap-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-[74px] animate-pulse rounded-2xl bg-canvas" />
              ))}
            </div>
          ) : (
            <ul className="mt-3.5 flex flex-col gap-2.5">
              {(data?.missions ?? []).map((mission) => {
                const isDone = mission.progress >= mission.target
                const pct = Math.min(100, Math.round((mission.progress / mission.target) * 100))

                return (
                  <li
                    key={mission.key}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border p-3 transition-colors',
                      isDone && !mission.claimed
                        ? 'border-amber-300/80 bg-amber-50/50'
                        : 'border-line bg-canvas/65',
                    )}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-surface shadow-xs">
                      <MissionIcon icon={mission.icon} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-extrabold text-ink">{mission.title}</p>
                        <span className="shrink-0 text-[10px] font-extrabold text-amber-700">
                          +{mission.coins} 🪙 · +{mission.xp} XP
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-ink-soft">{mission.description}</p>

                      {/* Progress Bar */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                          <div
                            style={{ width: `${pct}%` }}
                            className={cn(
                              'h-full rounded-full transition-[width] duration-300',
                              isDone
                                ? 'bg-linear-to-r from-emerald-400 to-teal-500'
                                : 'bg-linear-to-r from-lavender to-rose-400',
                            )}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-ink-soft tabular-nums">
                          {mission.progress}/{mission.target}
                        </span>
                      </div>
                    </div>

                    {/* Right CTA: Claim / Claimed / Go -> */}
                    {mission.claimed ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">
                        <Check className="size-3 stroke-[3]" />
                        Done
                      </span>
                    ) : isDone ? (
                      <button
                        type="button"
                        disabled={claimingKey !== null}
                        onClick={() => handleClaimMission(mission.key)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-linear-to-r from-amber-400 to-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition-transform active:scale-95 disabled:opacity-60"
                      >
                        {claimingKey === mission.key ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          'Claim'
                        )}
                      </button>
                    ) : (
                      <Link
                        href={mission.href}
                        aria-label={`Go to ${mission.title}`}
                        className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-plum-text transition-colors hover:bg-lavender-light/30"
                      >
                        <ChevronRight className="size-4" />
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
