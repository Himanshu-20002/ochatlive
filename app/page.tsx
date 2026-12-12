import { AuthDialogProvider } from '@/components/ochat/auth-dialog-provider'
import { BlindDateSection } from '@/components/ochat/blind-date-section'
import { ChatCallSection } from '@/components/ochat/chat-call-section'
import { DiscoverySection } from '@/components/ochat/discovery-section'
import { ExperienceCards } from '@/components/ochat/experience-cards'
import { FAQSection } from '@/components/ochat/faq-section'
import { FinalCTA } from '@/components/ochat/final-cta'
import { Footer } from '@/components/ochat/footer'
import { GamesSection } from '@/components/ochat/games-section'
import { GiftSection } from '@/components/ochat/gift-section'
import { HeroSection } from '@/components/ochat/hero-section'
import { HostRoomSection } from '@/components/ochat/host-room-section'
import { HowItWorks } from '@/components/ochat/how-it-works'
import { Navbar } from '@/components/ochat/navbar'
import { SafetySection } from '@/components/ochat/safety-section'

export default function Home() {
  return (
    <AuthDialogProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="overflow-x-clip">
        <HeroSection />
        <ExperienceCards />
        {/* <DiscoverySection /> */}
        <HostRoomSection />
        <BlindDateSection />
        <GamesSection />
        <ChatCallSection />
        <GiftSection />
        <SafetySection />
        <HowItWorks />
        {/* <FAQSection /> */}
        <FinalCTA />
      </main>
      <Footer />
    </AuthDialogProvider>
  )
}
