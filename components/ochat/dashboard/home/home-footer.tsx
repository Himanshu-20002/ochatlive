'use client'

import { Heart, Plus } from 'lucide-react'
import Link from 'next/link'
import { type CSSProperties, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const DECORATIVE_BUBBLES = [
  { position: 'top-0 right-1 size-4', delay: '0ms' },
  { position: 'top-1 right-7 size-6', delay: '280ms' },
  { position: 'top-7 left-1 size-5', delay: '520ms' },
  { position: 'bottom-2 left-3 size-4', delay: '780ms' },
] as const

const CONFETTI_PIECES = [
  { position: 'bottom-5 left-12', tilt: '-18deg', delay: '0ms' },
  { position: 'bottom-9 left-28', tilt: '32deg', delay: '450ms' },
] as const

export function HomeFooter() {
  const footerRef = useRef<HTMLElement>(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const node = footerRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting && !document.hidden)
      },
      { threshold: 0.15 },
    )

    const handleVisibilityChange = () => {
      if (document.hidden) setIsVisible(false)
    }

    observer.observe(node)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return (
    <footer
      ref={footerRef}
      aria-label="OchatLive Home Footer"
      className="relative mt-4 -mb-28 overflow-hidden border-t border-line/60 bg-[#f3f3f5]"
    >
      {/* Decorative white leaf silhouette on bottom-right */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 110"
        className="pointer-events-none absolute -right-2 bottom-7 h-24 w-28 text-white/90"
        fill="currentColor"
      >
        <path d="M98 12C68 24 46 52 44 92c28-10 52-36 54-80Z" />
        <path d="M116 56c-22 2-44 16-56 42 24 4 46-10 56-42Z" opacity="0.75" />
      </svg>

      {/* Main brand & craft section */}
      <div className="relative z-10 flex min-h-[148px] items-start justify-between px-5 pt-5 pb-10">
        <div>
          <p className="text-[36px] leading-none font-extrabold tracking-tight text-[#808286]">
            OchatLive<span className="text-[#e53928]">.</span>
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[15px] font-medium text-[#7b7d82]">
            <span>Crafted with</span>
            <Heart className="size-4 fill-[#e53928] text-[#e53928]" aria-label="love" />
            <span>for India</span>
          </p>
        </div>

        {/* Right decorative bubbles + interactive plus button */}
        <div className="relative mt-1 mr-1 flex h-24 w-24 items-center justify-center">
          {DECORATIVE_BUBBLES.map((bubble, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              style={isVisible ? { animationDelay: bubble.delay } : undefined}
              className={cn(
                'absolute rounded-full bg-[#d4d5d8] will-change-transform',
                bubble.position,
                isVisible && 'animate-footer-bubble',
              )}
            />
          ))}

          <Link
            href="/dashboard/rooms"
            aria-label="Explore or create a room"
            className={cn(
              'group relative z-10 mt-3 ml-5 grid size-12 place-items-center rounded-full bg-[#c93054] text-white/95 shadow-sm transition-transform duration-150 will-change-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              isVisible && 'animate-footer-fab',
            )}
          >
            <Plus
              className="size-6 stroke-[2.5] transition-transform duration-200 group-hover:rotate-90"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Floating confetti rectangles */}
        {CONFETTI_PIECES.map((piece, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={
              {
                '--tilt': piece.tilt,
                transform: `rotate(${piece.tilt})`,
                animationDelay: isVisible ? piece.delay : undefined,
              } as CSSProperties
            }
            className={cn(
              'pointer-events-none absolute h-4 w-3 rounded-[3px] border border-white/80 bg-[#d64550] shadow-xs will-change-transform',
              piece.position,
              isVisible && 'animate-footer-confetti',
            )}
          />
        ))}
      </div>

      {/* Bottom festival promo strip — OchatLive night & lavender-blush theme */}
      <div className="bg-night-deep relative flex flex-col items-center overflow-hidden px-4 pt-2 pb-[calc(4.25rem+1.25rem+env(safe-area-inset-bottom))]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-9 bg-[radial-gradient(ellipse_65%_75%_at_50%_50%,rgba(138,139,196,0.75),rgba(177,165,205,0.35)_55%,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-4 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-blush/85 to-transparent blur-[1px]"
        />
        <p className="relative z-10 text-[11px] leading-tight font-bold tracking-wide text-white drop-shadow-xs">
          70% off festival sale
        </p>
      </div>
    </footer>
  )
}
