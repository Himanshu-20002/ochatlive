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
      className="relative scroll-mt-24 overflow-hidden bg-lavender-light/30 py-24 sm:py-32"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-16 px-5 sm:px-8 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-10">
          <SectionHeading
            align="left"
            eyebrow="Games"
            titleId="games-title"
            title="Bring your friends. Let the fun begin."
            description="Play together, share laughs and turn your time on OChat into something memorable."
          />

          <ul className="grid w-full gap-4">
            {gameFeatures.map((feature, index) => {
              const Icon = feature.icon

              return (
                <li key={feature.title}>
                  <Reveal delay={index * 0.08}>
                    <div className="flex items-start gap-5 rounded-[22px] bg-surface p-5 shadow-card">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cream">
                        <Icon className="size-5 text-plum-text" aria-hidden="true" />
                      </span>
                      <div className="flex flex-col gap-1">
                        <h3 className="text-lg font-semibold text-ink">{feature.title}</h3>
                        <p className="text-sm leading-relaxed text-ink-soft">{feature.description}</p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ul>

          <Reveal delay={0.2}>
            <CtaButton href="/signup">Explore Games</CtaButton>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="relative flex justify-center">
          <Trophy aria-hidden="true" className="absolute top-8 left-0 z-20 size-8 text-gold sm:left-4" />
          <Dices aria-hidden="true" className="absolute right-0 bottom-20 z-20 size-9 text-plum sm:right-6" />
          <Star aria-hidden="true" className="absolute top-14 right-6 z-20 size-4 fill-gold text-gold" />
          <div role="img" aria-label="Preview of an OChat multiplayer game lobby" className="relative w-[250px] sm:w-[280px]">
            <PhoneFrame>
              <GameLobbyScreen />
            </PhoneFrame>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
