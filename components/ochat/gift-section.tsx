import type { LucideIcon } from 'lucide-react'
import { Crown, Gift, Sparkles } from 'lucide-react'
import Image from 'next/image'

import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type GiftHighlight = {
  icon: LucideIcon
  title: string
  description: string
}

const giftHighlights: GiftHighlight[] = [
  {
    icon: Gift,
    title: 'Send Virtual Gifts',
    description: 'Surprise someone during a conversation or a live room moment.',
  },
  {
    icon: Crown,
    title: 'Appreciate Hosts',
    description: 'Show appreciation for the hosts who make live rooms feel alive.',
  },
  {
    icon: Sparkles,
    title: 'Celebrate Special Moments',
    description: 'Mark milestones and new connections with a thoughtful gesture.',
  },
]

export function GiftSection() {
  return (
    <section
      id="gifts"
      aria-labelledby="gifts-title"
      className="relative scroll-mt-24 overflow-hidden bg-brand-plum py-14 text-surface sm:py-24 lg:py-32"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-8 px-4 sm:gap-14 sm:px-8 lg:grid-cols-2">
        <Reveal className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-[22px] ring-1 ring-gold/50 shadow-lavender sm:max-w-[420px] sm:rounded-[28px] lg:max-w-[560px]">
          <Image
            src="/images/gift-showcase.png"
            alt="A golden crown with pink gemstones, two pink roses, a lavender gift box with a gold ribbon and sparkling diamonds"
            fill
            sizes="(min-width: 1024px) 560px, 100vw"
            className="object-cover"
          />
        </Reveal>

        <div className="flex flex-col gap-6 sm:gap-10">
          <SectionHeading
            tone="dark"
            align="left"
            eyebrow="Virtual Gifts"
            titleId="gifts-title"
            title="Make every moment feel special."
            description="Celebrate conversations, appreciate your favourite hosts and send virtual gifts to make every interaction more memorable."
          />

          <ul className="flex flex-col gap-3 sm:gap-4">
            {giftHighlights.map((highlight, index) => {
              const Icon = highlight.icon

              return (
                <li key={highlight.title}>
                  <Reveal delay={index * 0.1}>
                    <div className="flex items-start gap-3.5 rounded-[18px] bg-surface/10 p-3.5 ring-1 ring-surface/15 backdrop-blur-sm sm:gap-5 sm:rounded-[22px] sm:p-5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-plum-text sm:size-12">
                        <Icon className="size-4 sm:size-5" aria-hidden="true" />
                      </span>
                      <div className="flex flex-col gap-0.5 sm:gap-1">
                        <h3 className="font-serif text-lg sm:text-2xl">{highlight.title}</h3>
                        <p className="text-xs leading-relaxed text-surface/85 sm:text-base">{highlight.description}</p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </section>
  )
}
