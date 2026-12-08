import { Fragment } from 'react'

import { cn } from '@/lib/utils'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

const journeySteps = [
  {
    number: '01',
    title: 'Create Your Profile',
    description: 'Join OChat and set up your profile.',
    className: 'bg-lavender-light/45',
  },
  {
    number: '02',
    title: 'Explore OChat',
    description: 'Discover people, rooms, games and experiences.',
    className: 'bg-blush/45',
  },
  {
    number: '03',
    title: 'Start Connecting',
    description: 'Chat, call, play and build connections.',
    className: 'bg-cream',
  },
]

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-title"
      className="scroll-mt-24 bg-surface py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <SectionHeading
          eyebrow="How It Works"
          titleId="how-it-works-title"
          title="Your OChat journey starts in three steps."
        />

        <ol className="mt-16 flex flex-col gap-6 lg:flex-row lg:items-stretch">
          {journeySteps.map((step, index) => (
            <Fragment key={step.number}>
              <li className="flex-1">
                <Reveal delay={index * 0.1} className="h-full">
                  <div className={cn('flex h-full flex-col gap-4 rounded-[24px] p-8', step.className)}>
                    <span className="font-serif text-6xl leading-none font-medium text-plum-text">{step.number}</span>
                    <h3 className="font-serif text-3xl leading-tight text-ink">{step.title}</h3>
                    <p className="leading-relaxed text-ink-soft">{step.description}</p>
                  </div>
                </Reveal>
              </li>
              {index < journeySteps.length - 1 && (
                <li aria-hidden="true" className="hidden items-center lg:flex">
                  <span className="h-0 w-12 border-t border-dashed border-plum/50" />
                </li>
              )}
            </Fragment>
          ))}
        </ol>
      </div>
    </section>
  )
}
