import { Heart } from 'lucide-react'

import { Avatar } from './avatar'
import { CtaButton } from './cta-button'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

const blindDateSteps = [
  {
    number: '01',
    title: 'Meet someone new.',
    description: 'Start with a fresh introduction and no pressure to say more than you want.',
  },
  {
    number: '02',
    title: 'Start a conversation.',
    description: 'Talk through chat or a call, and let the connection grow at your own pace.',
  },
  {
    number: '03',
    title: "Reveal when you're ready.",
    description: 'More about each other is shared only when you are both comfortable.',
  },
]

export function BlindDateSection() {
  return (
    <section
      id="blind-date"
      aria-labelledby="blind-date-title"
      className="relative scroll-mt-24 overflow-hidden bg-brand-romantic py-24 sm:py-32"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-8">
          <SectionHeading
            align="left"
            eyebrow="Blind Date"
            titleId="blind-date-title"
            title="Sometimes, the best connections begin with a little mystery."
            description="Meet someone new, enjoy the conversation and reveal more about each other when you're both comfortable."
          />
          <Reveal delay={0.2}>
            <CtaButton href="/signup">Discover Blind Date</CtaButton>
          </Reveal>
        </div>

        <Reveal delay={0.1}>
          <div
            role="img"
            aria-label="Two seats facing each other with a heart between them"
            className="relative flex min-h-[340px] items-center justify-center"
          >
            <Heart
              aria-hidden="true"
              className="absolute size-72 fill-soft-pink/50 text-transparent blur-2xl"
            />
            <div className="relative flex items-end gap-6 sm:gap-10">
              <div className="flex flex-col items-center gap-4">
                <Avatar initial="A" tone="plum" size="xl" className="ring-4 ring-surface/70" />
                <span aria-hidden="true" className="h-36 w-28 rounded-t-[4rem] rounded-b-[1.75rem] bg-surface/75 shadow-lavender sm:w-32" />
              </div>
              <Heart
                aria-hidden="true"
                className="mb-24 size-10 fill-blush text-blush drop-shadow-[0_0_14px_rgb(226_184_213/0.9)]"
              />
              <div className="flex flex-col items-center gap-4">
                <Avatar initial="J" tone="lavender" size="xl" className="ring-4 ring-surface/70" />
                <span aria-hidden="true" className="h-36 w-28 rounded-t-[4rem] rounded-b-[1.75rem] bg-surface/75 shadow-lavender sm:w-32" />
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      <div className="mx-auto mt-20 max-w-[1280px] px-5 sm:px-8">
        <ol className="grid gap-5 md:grid-cols-3">
          {blindDateSteps.map((step, index) => (
            <li key={step.number}>
              <Reveal delay={index * 0.1} className="h-full">
                <div className="flex h-full flex-col gap-4 rounded-[24px] bg-surface/80 p-8 shadow-card backdrop-blur-sm">
                  <span className="font-serif text-5xl leading-none font-medium text-plum-text">{step.number}</span>
                  <h3 className="font-serif text-3xl leading-tight text-ink">{step.title}</h3>
                  <p className="leading-relaxed text-ink-soft">{step.description}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-center text-sm text-plum-text">
          Reveals are always optional and mutual. Nothing is shared without both people agreeing.
        </p>
      </div>
    </section>
  )
}
