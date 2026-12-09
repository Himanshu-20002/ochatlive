import { ChevronLeft, Flame, Heart, HelpCircle, Mic, Zap } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { HotGamesStrip } from '../shared/hot-games-strip'

export function HomeHotGames() {
  return (
    <section aria-labelledby="hot-right-now" className="relative z-10 pt-2">
      <HotGamesStrip headingId="hot-right-now" title="Hot right now" />

      {/* Bento grid: Blind Date + Voice chat + Truth or Dare */}
      <div className="mt-3 grid grid-cols-12 gap-3 px-4">
        <Link
          href="/dashboard/rooms"
          className="relative col-span-7 row-span-2 flex min-h-44 flex-col justify-between overflow-hidden rounded-3xl border-2 border-white/35 bg-night-room p-4 text-surface shadow-[0_5px_0_rgba(30,27,75,0.42),0_10px_18px_rgba(30,27,75,0.2)] transition-all active:translate-y-0.5 active:shadow-[0_1px_0_rgba(30,27,75,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Image
            src="/images/blind-date-bg.jpg"
            alt="Romantic candlelit Blind Date room"
            fill
            sizes="(max-width: 767px) 60vw, 260px"
            className="object-cover object-center contrast-[1.05] saturate-[1.12]"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-br from-black/45 via-transparent to-transparent" />
          <div className="relative z-10">
            <p className="text-sm font-bold drop-shadow-xs">Blind Date</p>
            <p className="text-[11px] text-surface/90 drop-shadow-xs">224 playing</p>
            <ChevronLeft className="mt-1 size-4 text-surface/90" aria-hidden="true" />
          </div>
          <div className="relative z-10 flex items-center pl-2.5">
            <span className="grid size-8 place-items-center rounded-full bg-surface shadow-sm">
              <Heart className="size-4 fill-pink-500 text-pink-500" aria-hidden="true" />
            </span>
          </div>
        </Link>

        <Link
          href="/dashboard/rooms"
          aria-label="Join Voice chat"
          className="bg-voice-arcade group relative col-span-5 flex min-h-22 flex-col items-center justify-center overflow-hidden rounded-[22px] border-2 border-white/35 p-3 text-center text-surface shadow-[0_5px_0_rgba(30,27,75,0.42),0_10px_18px_rgba(30,27,75,0.2)] transition-all active:translate-y-0.5 active:shadow-[0_1px_0_rgba(30,27,75,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {/* Glossy top arcade highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-white/25 to-transparent"
          />

          {/* Animated holo-shimmer sweep */}
          <span
            aria-hidden="true"
            style={{ animationDelay: '1.6s' }}
            className="animate-card-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-linear-to-r from-transparent via-white/25 to-transparent"
          />

          {/* Glowing Mic flanked by bouncing neon soundwave bars */}
          <div className="relative z-10 flex items-center justify-center gap-2">
            <span aria-hidden="true" className="flex h-5 items-end gap-[2.5px]">
              <span style={{ animationDelay: '0ms' }} className="animate-eq-bar h-3 w-[3px] rounded-full bg-sky-300" />
              <span style={{ animationDelay: '200ms' }} className="animate-eq-bar h-5 w-[3px] rounded-full bg-fuchsia-400" />
              <span style={{ animationDelay: '360ms' }} className="animate-eq-bar h-3.5 w-[3px] rounded-full bg-pink-300" />
            </span>

            <span className="relative grid size-9 place-items-center rounded-full border border-pink-200/70 bg-white/15 shadow-[0_0_14px_rgba(244,114,182,0.8)] backdrop-blur-sm transition-transform duration-200 group-hover:scale-110">
              <Mic className="size-4.5 text-surface drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]" aria-hidden="true" />
            </span>

            <span aria-hidden="true" className="flex h-5 items-end gap-[2.5px]">
              <span style={{ animationDelay: '120ms' }} className="animate-eq-bar h-3.5 w-[3px] rounded-full bg-pink-300" />
              <span style={{ animationDelay: '280ms' }} className="animate-eq-bar h-5 w-[3px] rounded-full bg-sky-300" />
              <span style={{ animationDelay: '440ms' }} className="animate-eq-bar h-3 w-[3px] rounded-full bg-amber-300" />
            </span>
          </div>

          <span className="relative z-10 mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-black tracking-wide uppercase drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
            Voice chat
          </span>
        </Link>

        <Link
          href="/dashboard/rooms"
          aria-label="Play Truth or Dare"
          className="group relative col-span-5 flex min-h-22 items-center justify-between overflow-hidden rounded-[22px] border-2 border-white/35 bg-night-deep shadow-[0_5px_0_rgba(30,27,75,0.42),0_10px_18px_rgba(30,27,75,0.2)] transition-all active:translate-y-0.5 active:shadow-[0_1px_0_rgba(30,27,75,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {/* Neon cosmic halves */}
          <span
            aria-hidden="true"
            className="clip-truth-half absolute inset-0 transition-transform duration-300 group-hover:-translate-x-0.5"
          />
          <span
            aria-hidden="true"
            className="clip-dare-half absolute inset-0 transition-transform duration-300 group-hover:translate-x-0.5"
          />

          {/* Glossy top arcade highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-white/25 to-transparent"
          />

          {/* Animated holo-shimmer sweep */}
          <span
            aria-hidden="true"
            className="animate-card-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-linear-to-r from-transparent via-white/30 to-transparent"
          />

          {/* Glowing golden jagged lightning slash */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="animate-slash-flash pointer-events-none absolute inset-0 size-full"
          >
            <polyline
              points="58,0 49,44 55,48 42,100"
              fill="none"
              stroke="#FDE047"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Truth side with glowing question mark */}
          <span className="animate-td-truth relative z-10 flex w-1/2 flex-col items-start gap-0.5 pl-3 text-left text-surface">
            <HelpCircle className="size-3.5 text-sky-200 drop-shadow-[0_0_6px_rgba(56,189,248,0.9)]" aria-hidden="true" />
            <span className="text-[11px] font-black tracking-wide uppercase drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
              Truth
            </span>
          </span>

          {/* Center golden lightning VS chip */}
          <span
            aria-hidden="true"
            className="relative z-20 grid size-6 shrink-0 place-items-center rounded-full border-2 border-amber-200 bg-night-deep text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.75)]"
          >
            <Zap className="size-3 fill-amber-300" />
          </span>

          {/* Dare side with glowing flame */}
          <span className="animate-td-dare relative z-10 flex w-1/2 flex-col items-end gap-0.5 pr-3 text-right text-surface">
            <Flame className="size-3.5 fill-amber-300 text-amber-300 drop-shadow-[0_0_6px_rgba(251,113,133,0.9)]" aria-hidden="true" />
            <span className="text-[11px] font-black tracking-wide uppercase drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
              Dare
            </span>
          </span>
        </Link>
      </div>
    </section>
  )
}
