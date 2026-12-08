import type { LucideIcon } from 'lucide-react'
import { ArrowRight, Gamepad2, Heart, MessageCircle, Video } from 'lucide-react'
import Link from 'next/link'

import { cn } from '@/lib/utils'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type Experience = {
  eyebrow: string
  title: string
  description: string
  href: string
  linkLabel: string
  icon: LucideIcon
  cardClassName: string
}

const experiences: Experience[] = [
  {
    eyebrow: 'Chat',
    title: 'Conversations that connect.',
    description: 'Start conversations, share moments and get to know people.',
    href: '/signup',
    linkLabel: 'Start chatting',
    icon: MessageCircle,
    cardClassName: 'bg-lavender-light/45',
  },
  {
    eyebrow: 'Call',
    title: 'Bring people closer.',
    description: 'Make your conversations more personal with video calling.',
    href: '/signup',
    linkLabel: 'Start a call',
    icon: Video,
    cardClassName: 'bg-blush/45',
  },
  {
    eyebrow: 'Play',
    title: 'Let the fun begin.',
    description: 'Enjoy multiplayer games and shared experiences.',
    href: '#games',
    linkLabel: 'Explore games',
    icon: Gamepad2,
    cardClassName: 'bg-cream',
  },
  {
    eyebrow: 'Date',
    title: 'Discover something new.',
    description: 'Explore Blind Date experiences and discover someone special.',
    href: '#blind-date',
    linkLabel: 'Explore Blind Date',
    icon: Heart,
    cardClassName: 'bg-brand-romantic',
  },
]

export function ExperienceCards() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="scroll-mt-24 bg-surface py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <SectionHeading
          eyebrow="Features"
          titleId="features-title"
          title="One world. Four ways to connect."
          description="Whatever brings you here, there's a way to make the moment yours."
        />

        <ul className="mt-16 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {experiences.map((experience, index) => {
            const Icon = experience.icon

            return (
              <li key={experience.eyebrow}>
                <Reveal delay={index * 0.08} className="h-full">
                  <article
                    className={cn(
                      'group flex h-full flex-col gap-6 rounded-[24px] border border-gold/30 p-7 shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lavender',
                      experience.cardClassName,
                    )}
                  >
                    <span className="grid size-14 place-items-center rounded-2xl bg-surface shadow-card transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-105">
                      <Icon className="size-6 text-plum-text" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-3">
                      <p className="text-xs font-semibold tracking-[0.25em] text-plum-text uppercase">
                        {experience.eyebrow}
                      </p>
                      <h3 className="font-serif text-3xl leading-tight text-ink">{experience.title}</h3>
                      <p className="leading-relaxed text-ink-soft">{experience.description}</p>
                    </div>
                    <Link
                      href={experience.href}
                      className="mt-auto inline-flex w-fit items-center gap-2 text-sm font-semibold text-plum-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                    >
                      {experience.linkLabel}
                      <ArrowRight
                        className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  </article>
                </Reveal>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
