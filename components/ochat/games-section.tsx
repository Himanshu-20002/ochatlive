import type { LucideIcon } from 'lucide-react'
import { Dices, Gamepad2, Sparkles, Star, Trophy, UserPlus } from 'lucide-react'

import { GameLobbyScreen } from './app-screens'
import { CtaButton } from './cta-button'
import { PhoneFrame } from './phone-frame'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type GameFeature = {
  icon: LucideIcon
  title: string
  description: string
}

const gameFeatures: GameFeature[] = [
  {
    icon: Gamepad2,
    title: 'Multiplayer experiences',
    description: 'Shared rounds that bring everyone into the same moment.',
  },
  {
    icon: UserPlus,
    title: 'Invite friends',
    description: 'Bring the people you know into your lobby with one invite.',
  },
  {
    icon: Sparkles,
    title: 'Enjoy shared moments',
    description: 'Laugh together and keep the memories going.',
  },
]

export function GamesSection() {
  return (
    <section
      id="games"
      aria-labelledby="games-title"
      className="relative scroll-mt-24 overflow-hidden bg-lavender-light/30 py-14 sm:py-24 lg:py-32"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 sm:gap-16 sm:px-8 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-6 sm:gap-10">
          <SectionHeading
            align="left"
            eyebrow="Games"
            titleId="games-title"
            title="Bring your friends. Let the fun begin."
            description="Play together, share laughs and turn your time on OchatLive into something memorable."
          />

          <ul className="grid w-full gap-3 sm:gap-4">
            {gameFeatures.map((feature, index) => {
              const Icon = feature.icon

              return (
                <li key={feature.title}>
                  <Reveal delay={index * 0.08}>
                    <div className="flex items-start gap-3.5 rounded-[18px] bg-surface p-3.5 shadow-card sm:gap-5 sm:rounded-[22px] sm:p-5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream sm:size-11 sm:rounded-2xl">
                        <Icon className="size-4 text-plum-text sm:size-5" aria-hidden="true" />
                      </span>
                      <div className="flex flex-col gap-0.5 sm:gap-1">
                        <h3 className="text-sm font-semibold text-ink sm:text-lg">{feature.title}</h3>
                        <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">{feature.description}</p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ul>

          <Reveal delay={0.2}>
            <CtaButton href="/dashboard">Explore Games</CtaButton>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="relative flex justify-center">
          <Trophy aria-hidden="true" className="absolute top-6 left-2 z-20 size-6 text-gold sm:top-8 sm:left-4 sm:size-8" />
          <Dices aria-hidden="true" className="absolute right-2 bottom-16 z-20 size-7 text-plum sm:right-6 sm:bottom-20 sm:size-9" />
          <Star aria-hidden="true" className="absolute top-12 right-6 z-20 size-3.5 fill-gold text-gold sm:top-14 sm:size-4" />
          <div role="img" aria-label="Preview of an OchatLive multiplayer game lobby" className="relative w-[205px] sm:w-[270px]">
            <PhoneFrame>
              <GameLobbyScreen />
            </PhoneFrame>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
