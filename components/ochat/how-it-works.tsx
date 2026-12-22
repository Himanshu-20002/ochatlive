import { Fragment } from 'react'

import { cn } from '@/lib/utils'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

const journeySteps = [
  {
    number: '01',
    title: 'Create Your Profile',
    description: 'Join OchatLive and set up your profile.',
    className: 'bg-lavender-light/45',
  },
  {
    number: '02',
    title: 'Explore OchatLive',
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
      className="scroll-mt-24 bg-surface py-14 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <SectionHeading
          eyebrow="How It Works"
          titleId="how-it-works-title"
          title="Your OchatLive journey starts in three steps."
        />

        <ol className="mt-8 flex flex-col gap-3.5 sm:mt-14 sm:gap-6 lg:flex-row lg:items-stretch">
          {journeySteps.map((step, index) => (
            <Fragment key={step.number}>
              <li className="flex-1">
                <Reveal delay={index * 0.1} className="h-full">
                  <div
                    className={cn(
                      'flex h-full flex-col gap-2.5 rounded-[18px] p-5 sm:gap-4 sm:rounded-[24px] sm:p-8',
                      step.className,
                    )}
                  >
                    <span className="font-serif text-4xl leading-none font-medium text-plum-text sm:text-6xl">
                      {step.number}
                    </span>
                    <h3 className="font-serif text-2xl leading-tight text-ink sm:text-3xl">{step.title}</h3>
                    <p className="text-xs leading-relaxed text-ink-soft sm:text-base">{step.description}</p>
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
