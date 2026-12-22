import type { Metadata } from 'next'

import { LegalPageLayout } from '@/components/ochat/legal-page-layout'

export const metadata: Metadata = {
  title: 'Terms of Service | OchatLive',
  description: 'Terms and conditions governing use of the OchatLive social voice, chat, and gaming platform.',
}

export default function TermsOfServicePage() {
  return (
    <LegalPageLayout
      title="Terms of Service"
      subtitle="By creating an account or accessing OchatLive, you agree to follow these Terms of Service and our Community Guidelines."
      lastUpdated="December 12, 2026"
    >
      <section>
        <h2 className="text-base font-bold text-ink">1. Eligibility (18+ Only)</h2>
        <p className="mt-1.5 text-ink-soft">
          OchatLive is strictly intended for users aged 18 years and older. By signing up with Google and completing
          onboarding, you represent that you are at least 18 years of age.
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">2. Acceptable Conduct</h2>
        <p className="mt-1.5 text-ink-soft">
          Users must treat all participants in Official Chat Rooms, Game Party Rooms, and Blind Date Rooms with respect.
          Harassment, hate speech, impersonation, spam, or illegal activity will result in immediate account suspension.
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">3. Virtual Coins, Gifts &amp; Crowns</h2>
        <p className="mt-1.5 text-ink-soft">
          Gold Coins, Crowns, and virtual gifts are digital in-app items used for interactive gifting and room features
          on OchatLive. Welcome bonus coins are promotional credits and hold no cash value outside platform rules.
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">4. Changes &amp; Contact</h2>
        <p className="mt-1.5 text-ink-soft">
          We may update these Terms from time to time to reflect platform improvements. For questions, contact{' '}
          <span className="font-semibold text-ink">support@ochatlive.com</span>.
        </p>
      </section>
    </LegalPageLayout>
  )
}
