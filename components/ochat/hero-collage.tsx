'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { Gift } from 'lucide-react'
import Image from 'next/image'

const ORBIT_TEXT = 'Meet · Connect · Play · Feel the moment · '

export function HeroCollage() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[460px]">
      <div className="absolute inset-x-[8%] top-0 h-[82%] overflow-hidden rounded-t-full rounded-b-[2.5rem] shadow-phone ring-1 ring-gold/50">
        <Image
          src="/images/live-room.png"
          alt="Guests seated on a gilded stage in an OChat host room with a live audience"
          fill
          priority
          sizes="(min-width: 1024px) 400px, 80vw"
          className="object-cover"
        />
      </div>

      <div className="absolute bottom-0 left-0 aspect-square w-[44%]">
        <motion.div
          className="size-full rounded-full bg-canvas shadow-card"
          animate={shouldReduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
        >
          <svg viewBox="0 0 200 200" aria-hidden="true" className="size-full">
            <defs>
              <path id="ochat-orbit" d="M100,100 m-88,0 a88,88 0 1,1 176,0 a88,88 0 1,1 -176,0" />
            </defs>
            <text className="fill-plum-text text-[11px] font-semibold tracking-[0.3em] uppercase">
              <textPath href="#ochat-orbit">{ORBIT_TEXT}</textPath>
            </text>
          </svg>
        </motion.div>
        <div className="absolute inset-[20%] overflow-hidden rounded-full ring-4 ring-canvas shadow-card">
          <Image
            src="/images/gift-showcase.png"
            alt="Virtual gifts arranged for sending in OChat"
            fill
            sizes="160px"
            className="object-cover"
          />
        </div>
      </div>

      <div className="absolute top-6 right-0 flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-card">
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-soft-pink" />
        Live now · Host room
      </div>

      <div className="absolute right-4 bottom-12 flex items-center gap-3 rounded-2xl bg-surface p-3 pr-5 shadow-card ring-1 ring-gold/40">
        <span className="grid size-9 place-items-center rounded-xl bg-lavender-light/60">
          <Gift className="size-4 text-plum-text" aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="text-sm font-semibold text-ink">Sofia sent a rose</span>
          <span className="text-xs text-ink-soft">Just now</span>
        </span>
      </div>
    </div>
  )
}
