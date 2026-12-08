import { CtaButton } from './cta-button'
import { Reveal } from './reveal'

export function FinalCTA() {
  return (
    <section
      aria-labelledby="final-cta-title"
      className="relative overflow-hidden bg-brand-cta py-24 text-surface sm:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_50%_at_85%_15%,rgb(226_184_213/0.35),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8">
        <Reveal className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
          <h2 id="final-cta-title" className="font-serif text-5xl leading-[1.05] font-medium text-balance sm:text-6xl">
            Your next favourite connection starts here.
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-pretty text-surface/90">
            Discover a world of conversations, friendships, games and unexpected moments.
          </p>
          <CtaButton href="/signup" variant="light">
            Join OChat Today
          </CtaButton>
          <p className="text-xs font-semibold tracking-[0.35em] text-surface/85 uppercase">CHAT • CALL • PLAY • DATE</p>
        </Reveal>
      </div>
    </section>
  )
}
