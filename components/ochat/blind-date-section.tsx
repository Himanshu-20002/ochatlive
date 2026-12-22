import { EyeOff, Heart, MessageCircle, Mic } from 'lucide-react'
import Image from 'next/image'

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
          <div className="relative mx-auto w-full max-w-[560px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 rounded-[36px] bg-soft-pink/45 blur-3xl"
            />
            <div className="relative rounded-[28px] bg-surface/65 p-2.5 shadow-lavender ring-1 ring-surface/80 backdrop-blur-md">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[20px] ring-1 ring-gold/40 sm:aspect-[16/11]">
                <Image
                  src="/images/rooms/blind-date-room.jpg"
                  alt="Inside an OchatLive Blind Date Room showing two silhouetted guests seated behind frosted glass screens across a candlelit table"
                  fill
                  sizes="(min-width: 1024px) 560px, 100vw"
                  className="object-cover object-[64%_50%]"
                />

                <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-linear-to-b from-night-deep/75 via-night-deep/25 to-transparent p-3.5 sm:p-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/95 px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] text-night uppercase shadow-xs sm:px-3 sm:text-[11px]">
                    <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-night" />
                    Blind Date Room
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-night-deep/65 px-2.5 py-1 text-[11px] text-surface/95 ring-1 ring-surface/15 backdrop-blur-sm sm:px-3 sm:text-xs">
                    <EyeOff className="size-3 text-blush sm:size-3.5" aria-hidden="true" />
                    Hidden until mutual
                  </span>
                </div>

                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-night-deep/90 via-night-deep/45 to-transparent p-3.5 sm:p-5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center">
                      <Avatar initial="A" tone="plum" size="sm" className="ring-2 ring-surface/80" />
                      <span
                        aria-hidden="true"
                        className="z-10 -mx-1.5 grid size-5 place-items-center rounded-full bg-night-deep/85 ring-1 ring-blush/60"
                      >
                        <Heart className="size-2.5 fill-blush text-blush" />
                      </span>
                      <Avatar initial="J" tone="lavender" size="sm" className="ring-2 ring-surface/80" />
                    </div>
                    <div className="flex flex-col">
                      <p className="font-serif text-base leading-tight text-surface sm:text-lg">Mystery Match</p>
                      <p className="text-[11px] text-surface/75">Voice &amp; chat · Mutual reveal</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="grid size-8 place-items-center rounded-full bg-surface/15 text-surface ring-1 ring-surface/25 backdrop-blur-sm">
                      <Mic className="size-3.5" />
                    </span>
                    <span className="grid size-8 place-items-center rounded-full bg-surface/15 text-surface ring-1 ring-surface/25 backdrop-blur-sm">
                      <MessageCircle className="size-3.5" />
                    </span>
                    <span className="grid size-8 place-items-center rounded-full bg-blush text-night ring-1 ring-blush/80">
                      <Heart className="size-3.5 fill-night" />
                    </span>
                  </div>
                </div>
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
