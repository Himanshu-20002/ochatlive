'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { Gift } from 'lucide-react'
import Image from 'next/image'

const ORBIT_TEXT = 'Meet · Connect · Play · Feel the moment · '

export function HeroCollage() {
  const shouldReduceMotion = useReducedMotion()

  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[290px] sm:max-w-[390px] lg:max-w-[460px]">
      <div className="absolute inset-x-[8%] top-0 h-[82%] overflow-hidden rounded-t-full rounded-b-[2rem] shadow-phone ring-1 ring-gold/50 sm:rounded-b-[2.5rem]">
        <Image
          src="/images/live-room.png"
          alt="Guests seated on a gilded stage in an OchatLive host room with a live audience"
          fill
          priority
          sizes="(min-width: 1024px) 400px, 80vw"
          className="object-cover"
        />
      </div>

      <div className="absolute bottom-0 left-0 aspect-square w-[42%] sm:w-[44%]">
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
        <div className="absolute inset-[20%] overflow-hidden rounded-full ring-2 ring-canvas shadow-card sm:ring-4">
          <Image
            src="/images/gift-showcase.png"
            alt="Virtual gifts arranged for sending in OchatLive"
            fill
            sizes="160px"
            className="object-cover"
          />
        </div>
      </div>

      <div className="absolute top-4 right-0 flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[10px] font-semibold text-ink shadow-card sm:top-6 sm:gap-2 sm:px-4 sm:py-2 sm:text-xs">
        <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-soft-pink sm:size-2" />
        Live now · Host room
      </div>

      <div className="absolute right-2 bottom-8 flex items-center gap-2 rounded-xl bg-surface p-2 pr-3 shadow-card ring-1 ring-gold/40 sm:right-4 sm:bottom-12 sm:gap-3 sm:rounded-2xl sm:p-3 sm:pr-5">
        <span className="grid size-7 place-items-center rounded-lg bg-lavender-light/60 sm:size-9 sm:rounded-xl">
          <Gift className="size-3.5 text-plum-text sm:size-4" aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="text-xs font-semibold text-ink sm:text-sm">Sofia sent a rose</span>
          <span className="text-[10px] text-ink-soft sm:text-xs">Just now</span>
        </span>
      </div>
    </div>
  )
}
