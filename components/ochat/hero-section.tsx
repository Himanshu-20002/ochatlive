import { CtaButton } from './cta-button'
import { HeroCollage } from './hero-collage'
import { Reveal } from './reveal'

export function HeroSection() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-canvas bg-hero-glow">
      <div className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 pt-12 pb-20 sm:px-8 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-8 lg:pt-20 lg:pb-28">
        <div className="flex flex-col items-start gap-7">
          <Reveal>
            <p className="flex items-center gap-3 text-xs font-semibold tracking-[0.3em] text-plum-text uppercase">
              <span aria-hidden="true" className="h-px w-10 bg-gold" />
              YOUR WORLD OF CONNECTIONS
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <h1
              id="hero-title"
              className="font-serif text-5xl leading-[1.04] font-medium text-balance text-ink sm:text-6xl lg:text-7xl"
            >
              Meet. Connect. Play.{' '}
              <em className="font-normal text-plum-text italic">Feel the moment.</em>
            </h1>
          </Reveal>

          <Reveal delay={0.2}>
            <p className="max-w-xl text-lg leading-relaxed text-pretty text-ink-soft">
              Discover new people, join exciting live conversations, enjoy games and create connections that go beyond
              a simple hello.
            </p>
          </Reveal>

          <Reveal delay={0.3}>
            <div className="flex flex-wrap items-center gap-4">
              <CtaButton href="/signup">Get Started</CtaButton>
              <CtaButton href="#features" variant="secondary">
                Explore OChat
              </CtaButton>
            </div>
          </Reveal>

          <Reveal delay={0.4}>
            <p className="flex items-center gap-2 text-sm text-ink-soft">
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
