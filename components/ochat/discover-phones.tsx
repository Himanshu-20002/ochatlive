'use client'

import { motion } from 'framer-motion'
import { Bell, Gift, Heart, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { BlindDateScreen, HomeScreen, LiveRoomScreen } from './app-screens'
import { PhoneFrame } from './phone-frame'

type FloatingPhoneProps = {
  children: ReactNode
  className?: string
  delay: number
}

function FloatingPhone({ children, className, delay }: FloatingPhoneProps) {
  return (
    <motion.div
      className={cn('relative', className)}
      initial={{ opacity: 0, y: 48 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay, ease: 'easeOut' }}
    >
      <motion.div
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 6, delay: delay + 0.9, repeat: Infinity, ease: 'easeInOut' }}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

export function DiscoverPhones() {
  return (
    <div
      role="img"
      aria-label="Three OchatLive app screens: the discover home feed, a live host room and a Blind Date experience"
      className="relative isolate flex min-h-[420px] items-center justify-center py-8 sm:min-h-[520px]"
    >
      <div aria-hidden="true" className="absolute inset-x-6 top-1/2 -z-10 aspect-square w-[80%] -translate-y-1/2 rounded-full bg-brand-primary opacity-35 blur-3xl" />

      <FloatingPhone delay={0.2} className="-mr-12 hidden w-[190px] -rotate-3 sm:block lg:-mr-16 lg:w-[215px]">
        <PhoneFrame>
          <HomeScreen />
        </PhoneFrame>
      </FloatingPhone>

      <FloatingPhone delay={0.35} className="z-20 w-[210px] sm:w-[240px] lg:w-[262px]">
        <PhoneFrame>
          <LiveRoomScreen />
        </PhoneFrame>
      </FloatingPhone>

      <FloatingPhone delay={0.5} className="-ml-12 hidden w-[190px] rotate-3 sm:block lg:-ml-16 lg:w-[215px]">
        <PhoneFrame>
          <BlindDateScreen />
        </PhoneFrame>
      </FloatingPhone>

      <Heart aria-hidden="true" className="absolute top-8 left-2 z-30 size-6 fill-soft-pink text-soft-pink sm:left-4" />
      <Sparkles aria-hidden="true" className="absolute top-6 right-4 z-30 size-5 text-gold" />
      <Heart aria-hidden="true" className="absolute bottom-16 left-14 z-30 hidden size-3.5 fill-blush text-blush sm:block" />
      <span
        aria-hidden="true"
        className="absolute top-1/2 right-0 z-30 hidden size-11 -translate-y-1/2 place-items-center rounded-2xl bg-surface shadow-card ring-1 ring-gold/40 sm:grid"
      >
        <Gift className="size-5 text-plum-text" />
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-10 left-0 z-30 hidden items-center gap-2 rounded-full bg-surface px-3 py-2 text-[11px] font-semibold text-ink shadow-card sm:flex"
      >
        <Bell className="size-3.5 text-plum" />
        New connection
        <span className="size-1.5 rounded-full bg-gold" />
      </span>
    </div>
  )
}
