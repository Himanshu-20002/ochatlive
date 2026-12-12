'use client'

import { ChevronLeft, Coins, Play, RotateCcw, Trophy } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<GameState>(createInitialState())
  const statusRef = useRef<'idle' | 'playing' | 'gameover'>('idle')

  const [status, setStatus] = useState<'idle' | 'playing' | 'gameover'>('idle')
  const [score, setScore] = useState(0)
  const [coins, setCoins] = useState(0)
  const [bestScore, setBestScore] = useState(0)

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_SCORE_KEY) ?? '0')
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved)
    } catch {
      // Ignore storage errors
    }
  }, [])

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

        <div className="inline-flex items-center gap-1 rounded-full bg-cream px-3 py-1.5 text-xs font-extrabold text-plum-text">
          <Trophy className="size-3.5 text-gold" aria-hidden="true" />
          <span>{bestScore}</span>
        </div>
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
    </div>
  )
}
