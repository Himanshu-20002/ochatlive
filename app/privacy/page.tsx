import type { Metadata } from 'next'

import { LegalPageLayout } from '@/components/ochat/legal-page-layout'

export const metadata: Metadata = {
  title: 'Privacy Policy | OchatLive',
  description: 'How OchatLive collects, uses, and protects your account and Google Sign-In information.',
}

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="Your privacy matters at OchatLive. This policy explains what information we collect, how we use it, and how your data is protected."
      lastUpdated="December 12, 2026"
    >
      <section>
        <h2 className="text-base font-bold text-ink">1. Information We Collect</h2>
        <p className="mt-1.5 text-ink-soft">
          When you sign up or log in using Google Sign-In, we receive your basic Google profile details: your name,
          email address, profile picture, and unique Google account identifier. During onboarding, we also collect your
          age confirmation (18+) and optional gender/bio preferences.
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">2. How We Use Your Information</h2>
        <p className="mt-1.5 text-ink-soft">
          We use your information strictly to create and authenticate your OchatLive account, display your profile inside
          live voice/chat rooms, manage your virtual Gold Coins and Crowns wallet, and enforce our 18+ community safety
          rules. We never sell your personal data to third parties.
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">3. Data Storage &amp; Security</h2>
        <p className="mt-1.5 text-ink-soft">
          Account profiles and wallet ledgers are stored securely in encrypted MongoDB Atlas databases, and active
          sessions are authenticated using signed JSON Web Tokens (JWT).
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold text-ink">4. Account Deletion &amp; Contact</h2>
        <p className="mt-1.5 text-ink-soft">
          You may request access to, correction of, or deletion of your OchatLive account and associated data at any time by
          contacting our support team at <span className="font-semibold text-ink">support@ochatlive.com</span>.
        </p>
      </section>

    
    
    </LegalPageLayout>
  )
}
