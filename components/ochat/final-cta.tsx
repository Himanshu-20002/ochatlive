import { CtaButton } from './cta-button'
import { Reveal } from './reveal'

export function FinalCTA() {
  return (
    <section
      aria-labelledby="final-cta-title"
      className="relative overflow-hidden bg-brand-cta py-16 text-surface sm:py-24 lg:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_50%_at_85%_15%,rgb(226_184_213/0.35),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-[1280px] px-4 sm:px-8">
        <Reveal className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center sm:gap-6">
          <h2
            id="final-cta-title"
            className="font-serif text-3xl leading-[1.08] font-medium text-balance sm:text-5xl lg:text-6xl"
          >
            Your next favourite connection starts here.
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-pretty text-surface/90 sm:text-lg">
            Discover a world of conversations, friendships, games and unexpected moments.
          </p>
          <CtaButton href="/dashboard" variant="light">
            Get Started
          </CtaButton>
          <p className="text-[10px] font-semibold tracking-[0.28em] text-surface/85 uppercase sm:text-xs sm:tracking-[0.35em]">
            CHAT • CALL • PLAY • DATE
          </p>
        </Reveal>
      </div>
    </section>
  )
}
