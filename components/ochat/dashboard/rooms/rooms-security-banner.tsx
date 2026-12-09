'use client'

import { ChevronRight, Gift, Heart, Lock, Sparkles } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import { roomEventBanners, type RoomEventBanner } from '@/Data/rooms-dummy-data'
import { cn } from '@/lib/utils'

function BannerIcon({ icon }: { icon: RoomEventBanner['icon'] }) {
  if (icon === 'heart') return <Heart className="size-3 shrink-0 fill-rose-400 text-rose-400" aria-hidden="true" />
  if (icon === 'sparkles') return <Sparkles className="size-3 shrink-0 text-amber-300" aria-hidden="true" />
  if (icon === 'gift') return <Gift className="size-3 shrink-0 text-amber-300" aria-hidden="true" />
  return <Lock className="size-3 shrink-0 text-sky-300" aria-hidden="true" />
}

const tagAccentByIcon: Record<RoomEventBanner['icon'], string> = {
  lock: 'border-sky-300/45 bg-sky-500/25 text-sky-100',
  heart: 'border-rose-300/45 bg-rose-500/25 text-rose-100',
  sparkles: 'border-amber-300/45 bg-amber-500/25 text-amber-100',
  gift: 'border-fuchsia-300/45 bg-fuchsia-500/25 text-fuchsia-100',
}

export function RoomsSecurityBanner() {
  const trackRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const isPausedRef = useRef(false)

  const scrollToSlide = (index: number) => {
    const track = trackRef.current
    if (!track) return
    const target = track.children[index] as HTMLElement | undefined
    if (target) {
      track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' })
      setActiveIndex(index)
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isPausedRef.current) return
      setActiveIndex((prev) => {
        const next = (prev + 1) % roomEventBanners.length
        const track = trackRef.current
        const target = track?.children[next] as HTMLElement | undefined
        if (track && target) {
          track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' })
        }
        return next
      })
    }, 4500)

    return () => window.clearInterval(timer)
  }, [])

  const handleScroll = () => {
    const track = trackRef.current
    if (!track || track.clientWidth === 0) return
    const index = Math.round(track.scrollLeft / track.clientWidth)
    if (index >= 0 && index < roomEventBanners.length && index !== activeIndex) {
      setActiveIndex(index)
    }
  }

  return (
    <section
      aria-label="Featured posters and events"
      className="relative z-10 px-4 pt-4"
      onPointerEnter={() => {
        isPausedRef.current = true
      }}
      onPointerLeave={() => {
        isPausedRef.current = false
      }}
    >
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={handleScroll}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {roomEventBanners.map((banner, idx) => (
            <article
              key={banner.id}
              className="group relative flex min-h-40 w-full shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[24px] border-2 border-white/40 bg-night-deep p-4 pb-6 text-surface shadow-[0_6px_0_rgba(33,26,54,0.28),0_14px_24px_rgba(33,26,54,0.18)]"
            >
              <Image
                src={banner.image}
                alt={banner.title}
                fill
                priority={idx === 0}
                sizes="(max-width: 767px) 100vw, 420px"
                className="object-cover contrast-[1.06] saturate-[1.12] transition-transform duration-700 group-hover:scale-105"
              />
              {/* Tighter directional scrim so the poster artwork stays luminous */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-r from-night-deep/85 via-night-deep/35 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-linear-to-b from-white/15 to-transparent"
              />
              <div
                aria-hidden="true"
                style={{ animationDelay: `${idx * 1.2}s` }}
                className="animate-card-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-linear-to-r from-transparent via-white/20 to-transparent"
              />

              <div className="relative z-10 flex flex-col gap-1.5">
                <span
                  className={cn(
                    'inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-md',
                    tagAccentByIcon[banner.icon],
                  )}
                >
                  <BannerIcon icon={banner.icon} />
                  {banner.tag}
                </span>
                <h2 className="text-lg font-black leading-tight tracking-tight text-surface drop-shadow-sm">
                  {banner.title}
                </h2>
              </div>

              <div className="relative z-10 mt-3 flex items-end justify-between gap-3">
                <p className="max-w-[195px] text-xs leading-snug font-medium text-surface/90 drop-shadow-xs">
                  {banner.description}
                </p>
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/80 bg-surface/95 px-3.5 py-1.5 text-[11px] font-extrabold text-ink shadow-[0_3px_0_rgba(33,26,54,0.22)] backdrop-blur-md transition-all hover:bg-surface active:translate-y-0.5 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
                >
                  {banner.ctaLabel}
                  <ChevronRight className="size-3.5 stroke-[2.5]" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Bare pagination dots overlaid on the bottom of the carousel */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Event slides"
        >
          {roomEventBanners.map((banner, idx) => {
            const isCurrent = idx === activeIndex
            return (
              <button
                key={banner.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Show ${banner.title}`}
                onClick={() => scrollToSlide(idx)}
                className={cn(
                  'pointer-events-auto h-1.5 rounded-full transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface',
                  isCurrent ? 'w-4 bg-surface shadow-xs' : 'w-1.5 bg-surface/45 hover:bg-surface/75',
                )}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}
