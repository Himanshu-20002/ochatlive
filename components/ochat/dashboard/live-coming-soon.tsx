'use client'

import { ArrowRight, Radio, Sparkles } from 'lucide-react'
import Link from 'next/link'

export function LiveComingSoon() {
  return (
    <div
      role="dialog"
      aria-label="Live Coming Soon"
      className="fixed inset-x-0 top-0 bottom-20 z-30 flex items-center justify-center bg-white/45 px-5 backdrop-blur-[3px] md:mx-auto md:max-w-md"
    >
      <div className="w-full max-w-xs rounded-[28px] border border-white/80 bg-surface/92 p-6 text-center shadow-[0_18px_50px_rgba(32,16,58,0.16)] backdrop-blur-md">
        <div className="relative mx-auto flex size-16 items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full bg-primary/18 [animation-duration:2.4s]"
          />
          <div className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 via-fuchsia-500 to-violet-600 text-white shadow-md">
            <Radio className="size-7" aria-hidden="true" />
          </div>
        </div>

        <span className="mt-4 inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-amber-100/85 px-3 py-0.5 text-[11px] font-extrabold text-amber-800">
          <Sparkles className="size-3 text-amber-600" aria-hidden="true" />
          Coming Soon
        </span>

        <h1 className="mt-2.5 font-serif text-2xl font-semibold text-ink">
          Live
        </h1>
        <p className="mt-1 text-xs font-medium text-ink-soft">
          Live streaming is launching soon.
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/dashboard/rooms"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition-transform active:scale-95"
          >
            <span>Explore Live Rooms</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>

          <Link
            href="/dashboard"
            className="py-1.5 text-xs font-bold text-ink-soft transition-colors hover:text-ink"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  )
}
