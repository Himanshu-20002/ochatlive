import type { LucideIcon } from 'lucide-react'
import { Crown, Gift, Heart, Mic, Users } from 'lucide-react'
import Image from 'next/image'

import { CtaButton } from './cta-button'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type RoomFeatureLabel = {
  icon: LucideIcon
  label: string
}

const roomFeatureLabels: RoomFeatureLabel[] = [
  { icon: Crown, label: 'Host Seats' },
  { icon: Mic, label: 'Guest Speakers' },
  { icon: Users, label: 'Live Audience' },
  { icon: Heart, label: 'Reactions' },
  { icon: Gift, label: 'Virtual Gifts' },
]

export function HostRoomSection() {
  return (
    <section
      id="live-rooms"
      aria-labelledby="live-rooms-title"
      className="relative scroll-mt-24 overflow-hidden bg-night py-14 text-surface sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <SectionHeading
          tone="dark"
          eyebrow="Live Host Rooms"
          titleId="live-rooms-title"
          title="Don't just watch the moment. Be part of it."
          description="Step inside live rooms where people meet, conversations flow and every voice can become part of the experience."
        />

        <Reveal delay={0.1} className="relative mt-8 overflow-hidden rounded-[20px] ring-1 ring-gold/40 shadow-lavender sm:mt-14 sm:rounded-[28px]">
          <div className="relative aspect-[16/11] w-full sm:aspect-[16/8]">
            <Image
              src="/images/live-room.png"
              alt="A palace-inspired OchatLive live room with elevated blush host seats, champagne-gold details and a seated audience"
              fill
              sizes="(min-width: 1280px) 1200px, 100vw"
              className="object-cover"
            />
          </div>

          <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-linear-to-b from-night-deep/80 to-transparent p-3.5 sm:p-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blush px-2.5 py-0.5 text-[10px] font-bold tracking-[0.18em] text-night uppercase sm:gap-2 sm:px-3 sm:py-1 sm:text-[11px]">
              <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-night" />
              Live
            </span>
            <span className="rounded-full bg-night-deep/60 px-2.5 py-0.5 text-[11px] text-surface backdrop-blur-sm sm:px-3 sm:py-1 sm:text-xs">
              Host room
            </span>
          </div>

          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 bg-linear-to-t from-night-deep/90 to-transparent p-3.5 sm:gap-4 sm:p-7">
            <div className="flex max-w-sm flex-col gap-0.5 sm:gap-1">
              <p className="font-serif text-xl sm:text-3xl">Royal Lounge</p>
              <p className="text-xs leading-relaxed text-surface/80 sm:text-sm">
                Hosts, guest speakers and the audience share one stage.
              </p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2" aria-hidden="true">
              <span className="grid size-8 place-items-center rounded-full bg-surface/20 ring-1 ring-surface/30 backdrop-blur-sm sm:size-10">
                <Mic className="size-3.5 sm:size-4" />
              </span>
              <span className="grid size-8 place-items-center rounded-full bg-surface/20 ring-1 ring-surface/30 backdrop-blur-sm sm:size-10">
                <Heart className="size-3.5 fill-soft-pink text-soft-pink sm:size-4" />
              </span>
              <span className="grid size-8 place-items-center rounded-full bg-gold ring-1 ring-gold sm:size-10">
                <Gift className="size-3.5 text-night sm:size-4" />
              </span>
            </div>
          </div>
        </Reveal>

        <ul className="mt-6 flex flex-wrap justify-center gap-2 sm:mt-8 sm:gap-3" aria-label="Live room features">
          {roomFeatureLabels.map((feature) => {
            const Icon = feature.icon

            return (
              <li
                key={feature.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-night-deep/40 px-3 py-1.5 text-xs text-surface sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
              >
                <Icon className="size-3.5 text-blush sm:size-4" aria-hidden="true" />
                {feature.label}
              </li>
            )
          })}
        </ul>

        <div className="mt-8 flex justify-center sm:mt-12">
          <CtaButton href="/dashboard/rooms" variant="light">
            Explore Live Rooms
          </CtaButton>
        </div>
      </div>
    </section>
  )
}
