'use client'

import { ChevronLeft, Coins, Crown, Loader2, Play, RotateCcw, Trophy } from 'lucide-react'
import Link from 'next/link'
import { memo, useCallback, useEffect, useRef, useState } from 'react'

import { OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { getDmSocket } from '@/lib/chat-client'
import {
  fetchDynoLeaderboard,
  submitDynoScore,
  type DynoLeaderboardEntry,
} from '@/lib/dyno-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'
import { useUserProfileSheet } from '../user-profile-sheet'

const LOGICAL_W = 400
const LOGICAL_H = 240
const GROUND_Y = 196
const DINO_X = 52
const DINO_W = 28
const DINO_H = 34
const GRAVITY = 1550
const JUMP_VELOCITY = -540
const BEST_SCORE_KEY = 'ochat_dyno_best'

type Obstacle = {
  x: number
  w: number
  h: number
  kind: 'single' | 'double'
}

type CoinPickup = {
  x: number
  y: number
  r: number
  collected: boolean
}

type GameState = {
  dinoY: number
  dinoVy: number
  jumpsUsed: number
  speed: number
  distance: number
  coins: number
  runTime: number
  nextObstacleIn: number
  nextCoinIn: number
  obstacles: Obstacle[]
  coinItems: CoinPickup[]
  stars: { x: number; y: number; r: number }[]
}

function createInitialState(): GameState {
  return {
    dinoY: GROUND_Y - DINO_H,
    dinoVy: 0,
    jumpsUsed: 0,
    speed: 220,
    distance: 0,
    coins: 0,
    runTime: 0,
    nextObstacleIn: 0.9,
    nextCoinIn: 1.4,
    obstacles: [],
    coinItems: [],
    stars: [
      { x: 45, y: 38, r: 1.4 },
      { x: 112, y: 64, r: 1.8 },
      { x: 196, y: 28, r: 1.3 },
      { x: 268, y: 52, r: 1.6 },
      { x: 344, y: 34, r: 1.5 },
    ],
  }
}

export function DynoRunGame() {
  const { user } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const leaderboardRef = useRef<HTMLElement>(null)
  const stateRef = useRef<GameState>(createInitialState())
  const statusRef = useRef<'idle' | 'playing' | 'gameover'>('idle')
  const submittedRunRef = useRef(false)
  const pendingBroadcastRef = useRef<{
    entries: DynoLeaderboardEntry[]
    totalPlayers: number
  } | null>(null)

  const [status, setStatus] = useState<'idle' | 'playing' | 'gameover'>('idle')
  const [score, setScore] = useState(0)
  const [coins, setCoins] = useState(0)
  const [bestScore, setBestScore] = useState(0)

  const [entries, setEntries] = useState<DynoLeaderboardEntry[]>([])
  const [totalPlayers, setTotalPlayers] = useState(0)
  const [myRank, setMyRank] = useState<number | null>(null)
  const [myEntry, setMyEntry] = useState<DynoLeaderboardEntry | null>(null)
  const [lbLoading, setLbLoading] = useState(true)
  const [lbError, setLbError] = useState<string | null>(null)
  const [isNewBest, setIsNewBest] = useState(false)

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_SCORE_KEY) ?? '0')
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const loadLeaderboard = useCallback(async (signal?: AbortSignal) => {
    setLbError(null)
    try {
      const data = await fetchDynoLeaderboard(20, signal)
      if (signal?.aborted) return
      setEntries(data.entries)
      setTotalPlayers(data.totalPlayers)
      setMyRank(data.myRank)
      setMyEntry(data.myEntry)
      if (data.myEntry && data.myEntry.bestScore > 0) {
        setBestScore((prev) => {
          const next = Math.max(prev, data.myEntry!.bestScore)
          try {
            window.localStorage.setItem(BEST_SCORE_KEY, String(next))
          } catch {
            // Ignore storage errors
          }
          return next
        })
      }
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) return
      setLbError(err instanceof Error ? err.message : 'Could not load leaderboard')
    } finally {
      if (!signal?.aborted) setLbLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadLeaderboard(controller.signal)
    return () => controller.abort()
  }, [loadLeaderboard])

  // Real-time Socket.IO sync across all connected users
  useEffect(() => {
    const socket = getDmSocket()
    if (!socket) return

    const onLeaderboardUpdated = (payload: {
      entries?: DynoLeaderboardEntry[]
      totalPlayers?: number
    }) => {
      if (!Array.isArray(payload?.entries)) return
      const snapshot = {
        entries: payload.entries,
        totalPlayers: typeof payload.totalPlayers === 'number' ? payload.totalPlayers : payload.entries.length,
      }
      if (statusRef.current === 'playing') {
        pendingBroadcastRef.current = snapshot
        return
      }
      setEntries(snapshot.entries)
      setTotalPlayers(snapshot.totalPlayers)
      if (user?.id) {
        const idx = snapshot.entries.findIndex((e) => e.userId === user.id)
        if (idx >= 0) {
          setMyRank(idx + 1)
          setMyEntry(snapshot.entries[idx])
        }
      }
    }

    socket.on('dyno:leaderboard_updated', onLeaderboardUpdated)
    return () => {
      socket.off('dyno:leaderboard_updated', onLeaderboardUpdated)
    }
  }, [user?.id])

  // Refresh leaderboard when returning to tab
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden && statusRef.current !== 'playing') {
        void loadLeaderboard()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [loadLeaderboard])

  // Submit score once on gameover & flush any buffered live updates
  useEffect(() => {
    if (status === 'playing') {
      submittedRunRef.current = false
      setIsNewBest(false)
      return
    }

    if (pendingBroadcastRef.current) {
      const buffered = pendingBroadcastRef.current
      pendingBroadcastRef.current = null
      setEntries(buffered.entries)
      setTotalPlayers(buffered.totalPlayers)
    }

    if (status === 'gameover' && !submittedRunRef.current && score > 0 && user) {
      submittedRunRef.current = true
      void submitDynoScore(score, coins)
        .then((res) => {
          setEntries(res.entries)
          setTotalPlayers(res.totalPlayers)
          setMyRank(res.myRank)
          setMyEntry(res.myEntry)
          setIsNewBest(res.isNewBest)
          if (res.bestScore > 0) {
            setBestScore((prev) => Math.max(prev, res.bestScore))
          }
        })
        .catch(() => {})
    }
  }, [status, score, coins, user])

  const startGame = useCallback(() => {
    stateRef.current = createInitialState()
    statusRef.current = 'playing'
    setStatus('playing')
    setScore(0)
    setCoins(0)
  }, [])

  const triggerJump = useCallback(() => {
    if (statusRef.current !== 'playing') {
      startGame()
      return
    }
    const g = stateRef.current
    if (g.jumpsUsed < 2) {
      g.dinoVy = JUMP_VELOCITY
      g.jumpsUsed += 1
    }
  }, [startGame])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault()
        triggerJump()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [triggerJump])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = LOGICAL_W * dpr
    canvas.height = LOGICAL_H * dpr

    let rafId = 0
    let lastTime = performance.now()
    let lastDisplayedScore = -1

    const drawScene = (g: GameState) => {
      ctx.save()
      ctx.scale(dpr, dpr)

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H)
      sky.addColorStop(0, '#132a2e')
      sky.addColorStop(0.65, '#1d4d4f')
      sky.addColorStop(1, '#0d2622')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H)

      // Twinkling parallax stars
      ctx.fillStyle = 'rgba(254, 243, 199, 0.75)'
      for (const s of g.stars) {
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        ctx.fill()
      }

      // Ground track
      ctx.fillStyle = '#0a1f1c'
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y)
      ctx.strokeStyle = '#34d399'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(0, GROUND_Y)
      ctx.lineTo(LOGICAL_W, GROUND_Y)
      ctx.stroke()

      // Moving ground dashes
      ctx.fillStyle = 'rgba(52, 211, 153, 0.35)'
      const dashOffset = (g.distance * 8) % 36
      for (let x = -dashOffset; x < LOGICAL_W; x += 36) {
        ctx.fillRect(x, GROUND_Y + 10, 14, 2)
      }

      // Collectible Gold Coins
      for (const c of g.coinItems) {
        if (c.collected) continue
        ctx.fillStyle = '#fbbf24'
        ctx.beginPath()
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#fef3c7'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }

      // Cactus obstacles
      for (const ob of g.obstacles) {
        const oy = GROUND_Y - ob.h
        ctx.fillStyle = '#10b981'
        ctx.beginPath()
        ctx.roundRect(ob.x, oy, ob.w, ob.h, 4)
        ctx.fill()
        ctx.fillStyle = '#6ee7b7'
        ctx.fillRect(ob.x + 3, oy + 4, 3, ob.h - 8)
        if (ob.kind === 'double') {
          ctx.fillStyle = '#059669'
          ctx.beginPath()
          ctx.roundRect(ob.x + ob.w + 3, oy + 7, ob.w - 4, ob.h - 7, 3)
          ctx.fill()
        }
      }

      // Dino character (crisp vector dino with running leg animation)
      const dx = DINO_X
      const dy = g.dinoY
      const onGround = dy >= GROUND_Y - DINO_H - 0.5
      const legStride = onGround ? Math.sin(g.runTime * 18) * 3 : 0

      // Tail
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.moveTo(dx + 4, dy + 16)
      ctx.lineTo(dx - 8, dy + 10)
      ctx.lineTo(dx + 4, dy + 22)
      ctx.closePath()
      ctx.fill()

      // Body
      ctx.fillStyle = '#6ee7b7'
      ctx.beginPath()
      ctx.roundRect(dx + 3, dy + 11, 18, 17, 6)
      ctx.fill()

      // Head & snout
      ctx.fillStyle = '#a7f3d0'
      ctx.beginPath()
      ctx.roundRect(dx + 10, dy, 18, 14, 5)
      ctx.fill()

      // Eye
      ctx.fillStyle = '#064e3b'
      ctx.beginPath()
      ctx.arc(dx + 22, dy + 5, 2, 0, Math.PI * 2)
      ctx.fill()

      // Legs
      ctx.fillStyle = '#34d399'
      ctx.fillRect(dx + 6, dy + 27, 4, 7 + legStride)
      ctx.fillRect(dx + 14, dy + 27, 4, 7 - legStride)

      ctx.restore()
    }

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      const g = stateRef.current

      if (statusRef.current === 'playing') {
        g.runTime += dt
        g.speed = Math.min(440, 220 + g.runTime * 7.5)
        g.distance += (g.speed * dt) / 18

        // Star parallax
        for (const s of g.stars) {
          s.x -= g.speed * 0.08 * dt
          if (s.x < -4) s.x = LOGICAL_W + 4
        }

        // Dino jump & gravity
        g.dinoVy += GRAVITY * dt
        g.dinoY += g.dinoVy * dt
        if (g.dinoY >= GROUND_Y - DINO_H) {
          g.dinoY = GROUND_Y - DINO_H
          g.dinoVy = 0
          g.jumpsUsed = 0
        }

        // Spawn obstacles
        g.nextObstacleIn -= dt
        if (g.nextObstacleIn <= 0) {
          const isDouble = Math.random() > 0.62
          const h = 24 + Math.round(Math.random() * 14)
          g.obstacles.push({
            x: LOGICAL_W + 16,
            w: 14,
            h,
            kind: isDouble ? 'double' : 'single',
          })
          g.nextObstacleIn = Math.max(0.68, 1.35 - g.runTime * 0.015) + Math.random() * 0.45
        }

        // Spawn coins
        g.nextCoinIn -= dt
        if (g.nextCoinIn <= 0) {
          g.coinItems.push({
            x: LOGICAL_W + 20,
            y: GROUND_Y - 46 - Math.random() * 34,
            r: 7,
            collected: false,
          })
          g.nextCoinIn = 1.2 + Math.random() * 1.1
        }

        // Move & collide obstacles
        const dinoBox = {
          x: DINO_X + 6,
          y: g.dinoY + 4,
          w: DINO_W - 10,
          h: DINO_H - 6,
        }

        for (const ob of g.obstacles) {
          ob.x -= g.speed * dt
          const totalW = ob.kind === 'double' ? ob.w * 2 : ob.w
          const obY = GROUND_Y - ob.h
          if (
            dinoBox.x < ob.x + totalW - 3 &&
            dinoBox.x + dinoBox.w > ob.x + 3 &&
            dinoBox.y + dinoBox.h > obY + 3
          ) {
            statusRef.current = 'gameover'
            setStatus('gameover')
            const finalScore = Math.floor(g.distance) + g.coins * 10
            setScore(finalScore)
            setBestScore((prev) => {
              const nextBest = Math.max(prev, finalScore)
              try {
                window.localStorage.setItem(BEST_SCORE_KEY, String(nextBest))
              } catch {
                // Ignore storage errors
              }
              return nextBest
            })
            break
          }
        }
        g.obstacles = g.obstacles.filter((ob) => ob.x > -40)

        // Move & collect coins
        for (const c of g.coinItems) {
          c.x -= g.speed * dt
          if (
            !c.collected &&
            dinoBox.x < c.x + c.r &&
            dinoBox.x + dinoBox.w > c.x - c.r &&
            dinoBox.y < c.y + c.r &&
            dinoBox.y + dinoBox.h > c.y - c.r
          ) {
            c.collected = true
            g.coins += 1
            setCoins(g.coins)
          }
        }
        g.coinItems = g.coinItems.filter((c) => !c.collected && c.x > -20)

        const currentScore = Math.floor(g.distance) + g.coins * 10
        if (currentScore !== lastDisplayedScore) {
          lastDisplayedScore = currentScore
          setScore(currentScore)
        }
      }

      drawScene(g)
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const handleOpenProfile = useCallback(
    (userId: string, name: string, avatar: string) => {
      openUserProfile(userId, { name, avatarUrl: avatar })
    },
    [openUserProfile],
  )

  const handleRetryLeaderboard = useCallback(() => {
    void loadLeaderboard()
  }, [loadLeaderboard])

  return (
    <div className="flex flex-1 flex-col bg-canvas px-4 pt-4 pb-6">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-xs transition-transform active:scale-95"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Back
        </Link>

        <h1 className="font-serif text-xl font-semibold text-ink">🦖 Dyno Run</h1>

        <button
          type="button"
          onClick={() => {
            if (statusRef.current !== 'playing') {
              leaderboardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          }}
          aria-label="View global leaderboard"
          className="inline-flex items-center gap-1 rounded-full bg-cream px-3 py-1.5 text-xs font-extrabold text-plum-text transition-transform active:scale-95"
        >
          <Trophy className="size-3.5 text-gold" aria-hidden="true" />
          <span>{bestScore}</span>
        </button>
      </header>

      {/* Live Scoreboard */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-card">
          <p className="text-[11px] font-semibold text-ink-soft">Score</p>
          <p className="text-xl font-black tabular-nums text-ink">{score}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-card">
          <p className="text-[11px] font-semibold text-ink-soft">Coins Collected</p>
          <p className="flex items-center gap-1.5 text-xl font-black tabular-nums text-amber-600">
            <Coins className="size-4.5 text-gold" aria-hidden="true" />
            {coins}
          </p>
        </div>
      </div>

      {/* Interactive Canvas Stage */}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={triggerJump}
        aria-label="Dyno Run game stage, tap to jump"
        className="relative mt-4 aspect-[5/3] w-full cursor-pointer overflow-hidden rounded-3xl border-2 border-emerald-400/40 bg-[#132a2e] shadow-lavender select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <canvas ref={canvasRef} className="h-full w-full block" />

        {status !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0a1f1c]/70 p-4 text-center backdrop-blur-[2px]">
            <p className="text-lg font-black text-white">
              {status === 'idle' ? 'Ready to Run?' : `Game Over • Score ${score}`}
            </p>
            <p className="text-xs text-emerald-100/85">
              Tap anywhere or press Space to jump &amp; double-jump!
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2 text-xs font-extrabold text-white shadow-md">
              {status === 'idle' ? (
                <>
                  <Play className="size-3.5 fill-white" aria-hidden="true" />
                  Tap to Start
                </>
              ) : (
                <>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Play Again
                </>
              )}
            </span>
          </div>
        )}
      </div>

      <p className="mt-3 text-center text-xs text-ink-soft">
        Tip: You can double-tap mid-air to clear tall double-cactus hurdles!
      </p>

      {/* Live Global Leaderboard (memoized so 60fps score ticks never re-render rows) */}
      <DynoLeaderboardCard
        sectionRef={leaderboardRef}
        entries={entries}
        totalPlayers={totalPlayers}
        myRank={myRank}
        myEntry={myEntry}
        loading={lbLoading}
        error={lbError}
        isNewBest={isNewBest}
        isPlaying={status === 'playing'}
        currentUserId={user?.id}
        onRetry={handleRetryLeaderboard}
        onSelectPlayer={handleOpenProfile}
      />
    </div>
  )
}

type DynoLeaderboardCardProps = {
  sectionRef: React.RefObject<HTMLElement | null>
  entries: DynoLeaderboardEntry[]
  totalPlayers: number
  myRank: number | null
  myEntry: DynoLeaderboardEntry | null
  loading: boolean
  error: string | null
  isNewBest: boolean
  isPlaying: boolean
  currentUserId?: string
  onRetry: () => void
  onSelectPlayer: (userId: string, name: string, avatar: string) => void
}

const DynoLeaderboardCard = memo(function DynoLeaderboardCard({
  sectionRef,
  entries,
  totalPlayers,
  myRank,
  myEntry,
  loading,
  error,
  isNewBest,
  isPlaying,
  currentUserId,
  onRetry,
  onSelectPlayer,
}: DynoLeaderboardCardProps) {
  return (
    <section
      ref={sectionRef}
      aria-label="Dyno Run Global Leaderboard"
      className="mt-5 rounded-3xl border border-line bg-surface p-4 shadow-card [contain:layout_style]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-2xl bg-amber-100 text-amber-600">
            <Trophy className="size-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-extrabold text-ink">Global Leaderboard</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
                LIVE
              </span>
            </div>
            <p className="text-[11px] text-ink-soft">
              {totalPlayers > 0
                ? `${totalPlayers} player${totalPlayers === 1 ? '' : 's'} ranked worldwide`
                : 'Be the first to set a global record'}
            </p>
          </div>
        </div>

        {isNewBest && (
          <span className="rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-xs">
            New Best!
          </span>
        )}
      </div>

      {/* Pinned Your Rank Banner */}
      {myEntry && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/70 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-amber-400/20 text-xs font-black text-amber-800">
              #{myRank ?? myEntry.rank}
            </span>
            <span className="text-xs font-extrabold text-ink">Your Best Rank</span>
          </div>
          <div className="flex items-center gap-3 text-xs font-extrabold tabular-nums">
            <span className="flex items-center gap-1 text-amber-700">
              <Coins className="size-3.5 text-gold" aria-hidden="true" />
              {myEntry.bestCoins}
            </span>
            <span className="text-ink">{myEntry.bestScore} pts</span>
          </div>
        </div>
      )}

      {/* Top 20 List */}
      <div className="mt-3">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-ink-soft">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            <span>Syncing global scores...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-xs font-semibold text-rose-600">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full bg-primary px-3.5 py-1 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        ) : entries.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-soft">
            No scores recorded yet. Tap &quot;Tap to Start&quot; above to claim #1!
          </p>
        ) : (
          <ul className="space-y-1.5">
            {entries.map((entry) => {
              const avatar = resolveAvatarUrl(entry.avatarUrl) || PRESET_AVATARS[0].src
              const isSelf = currentUserId === entry.userId
              const rankBadgeClass =
                entry.rank === 1
                  ? 'bg-amber-400 text-amber-950'
                  : entry.rank === 2
                    ? 'bg-slate-300 text-slate-900'
                    : entry.rank === 3
                      ? 'bg-orange-300 text-orange-950'
                      : 'bg-surface-soft text-ink-soft'

              return (
                <li key={entry.userId}>
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={() => onSelectPlayer(entry.userId, entry.name, avatar)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left transition-colors',
                      isSelf
                        ? 'border-primary/35 bg-primary/5'
                        : 'border-line/70 bg-surface-soft/45 hover:bg-surface-soft',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={cn(
                          'grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-black',
                          rankBadgeClass,
                        )}
                      >
                        {entry.rank === 1 ? (
                          <Crown className="size-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          entry.rank
                        )}
                      </span>

                      <div className="relative size-9 shrink-0">
                        <OfficialAvatarFrame
                          tier={entry.officialTier}
                          className="size-9"
                          frameClassName="h-[138%] w-[138%]"
                        >
                          <img
                            src={avatar}
                            alt={entry.name}
                            loading="eager"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                                e.currentTarget.src = PRESET_AVATARS[0].src
                              }
                            }}
                            className="size-9 rounded-full border border-line/60 object-cover"
                          />
                        </OfficialAvatarFrame>
                        {entry.online && (
                          <span
                            aria-label="Online"
                            className="absolute right-0 bottom-0 z-20 size-2.5 rounded-full border-2 border-surface bg-emerald-500"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-extrabold text-ink">
                            {entry.name}
                            {isSelf ? ' (You)' : ''}
                          </span>
                          {entry.officialTier !== 'NONE' && (
                            <VerifiedTick className="size-3 shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] font-medium text-ink-soft">
                          Lv.{entry.level} • {entry.gamesPlayed} run{entry.gamesPlayed === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-black text-ink">{entry.bestScore}</p>
                      <p className="flex items-center justify-end gap-0.5 text-[10px] font-bold text-amber-600">
                        <Coins className="size-2.5 text-gold" aria-hidden="true" />
                        {entry.bestCoins}
                      </p>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
})
