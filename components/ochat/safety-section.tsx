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
    description: 'OChat is intended for adults aged 18 and above.',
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
      className="scroll-mt-24 bg-canvas py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <SectionHeading
          eyebrow="Trust & Safety"
          titleId="safety-title"
          title="Connections should always feel comfortable."
          description="Your comfort matters. OChat is designed with features that encourage respectful and responsible interactions."
        />

        <ul className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {safetyCards.map((card, index) => {
            const Icon = card.icon

            return (
              <li key={card.title}>
                <Reveal delay={index * 0.08} className="h-full">
                  <div className="flex h-full flex-col gap-5 rounded-[24px] border border-line bg-surface p-7 shadow-card">
                    <span className="grid size-14 place-items-center rounded-2xl bg-lavender-light/40">
                      <Icon className="size-6 text-plum-text" aria-hidden="true" />
                    </span>
                    <h3 className="font-serif text-2xl leading-tight text-ink">{card.title}</h3>
                    <p className="leading-relaxed text-ink-soft">{card.description}</p>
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
