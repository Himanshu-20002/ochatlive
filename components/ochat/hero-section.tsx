import { GetStartedButton } from './auth-dialog-provider'
import { CtaButton } from './cta-button'
import { HeroCollage } from './hero-collage'
import { Reveal } from './reveal'

export function HeroSection() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-canvas bg-hero-glow">
      <div className="mx-auto grid max-w-[1280px] items-center gap-8 px-4 pt-8 pb-14 sm:gap-12 sm:px-8 sm:pt-16 sm:pb-20 lg:grid-cols-[1fr_1.05fr] lg:gap-8 lg:pt-20 lg:pb-28">
        <div className="flex flex-col items-start gap-4 sm:gap-7">
          <Reveal>
            <p className="flex items-center gap-2.5 text-[10px] font-semibold tracking-[0.24em] text-plum-text uppercase sm:gap-3 sm:text-xs sm:tracking-[0.3em]">
              <span aria-hidden="true" className="h-px w-7 bg-gold sm:w-10" />
              YOUR WORLD OF CONNECTIONS
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <h1
              id="hero-title"
              className="font-serif text-[2.15rem] leading-[1.06] font-medium text-balance text-ink sm:text-5xl md:text-6xl lg:text-7xl"
            >
              Meet. Connect. Play.{' '}
              <em className="font-normal text-plum-text italic">Feel the moment.</em>
            </h1>
          </Reveal>

          <Reveal delay={0.2}>
            <p className="max-w-xl text-sm leading-relaxed text-pretty text-ink-soft sm:text-base lg:text-lg">
              Discover new people, join exciting live conversations, enjoy games and create connections that go beyond
              a simple hello.
            </p>
          </Reveal>

          <Reveal delay={0.3}>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <GetStartedButton />
              <CtaButton href="#features" variant="secondary">
                Explore OchatLive
              </CtaButton>
            </div>
          </Reveal>

          <Reveal delay={0.4}>
            <p className="flex items-center gap-2 text-xs text-ink-soft sm:text-sm">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
              One platform. Endless ways to connect.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.25}>
          <HeroCollage />
        </Reveal>
      </div>
    </section>
  )
}
