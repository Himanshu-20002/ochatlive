import type { LucideIcon } from 'lucide-react'
import { Ban, BadgeCheck, Flag, ShieldCheck } from 'lucide-react'

import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type SafetyCard = {
  icon: LucideIcon
  title: string
  description: string
}

const safetyCards: SafetyCard[] = [
  {
    icon: ShieldCheck,
    title: '18+ Community',
    description: 'OchatLive is intended for adults aged 18 and above.',
  },
  {
    icon: BadgeCheck,
    title: 'Account Verification',
    description: 'Verification helps add confidence to profiles across the community.',
  },
  {
    icon: Ban,
    title: 'User Controls — Block and Report',
    description: 'Block people or report behaviour that makes you uncomfortable.',
  },
  {
    icon: Flag,
    title: 'Community Moderation',
    description: 'Community guidelines set clear expectations for respectful conversations.',
  },
]

export function SafetySection() {
  return (
    <section
      id="safety"
      aria-labelledby="safety-title"
      className="scroll-mt-24 bg-canvas py-14 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <SectionHeading
          eyebrow="Trust & Safety"
          titleId="safety-title"
          title="Connections should always feel comfortable."
          description="Your comfort matters. OchatLive is designed with features that encourage respectful and responsible interactions."
        />

        <ul className="mt-8 grid grid-cols-2 gap-3 sm:mt-14 sm:gap-6 lg:grid-cols-4">
          {safetyCards.map((card, index) => {
            const Icon = card.icon

            return (
              <li key={card.title}>
                <Reveal delay={index * 0.08} className="h-full">
                  <div className="flex h-full flex-col gap-3 rounded-[18px] border border-line bg-surface p-4 shadow-card sm:gap-5 sm:rounded-[24px] sm:p-7">
                    <span className="grid size-10 place-items-center rounded-xl bg-lavender-light/40 sm:size-14 sm:rounded-2xl">
                      <Icon className="size-4.5 text-plum-text sm:size-6" aria-hidden="true" />
                    </span>
                    <h3 className="font-serif text-lg leading-tight text-ink sm:text-2xl">{card.title}</h3>
                    <p className="text-xs leading-relaxed text-ink-soft sm:text-base">{card.description}</p>
                  </div>
                </Reveal>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
