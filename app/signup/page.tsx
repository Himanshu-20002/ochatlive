import { GoogleAuthPanel } from '@/components/ochat/google-auth-modal'

export default function SignupPage() {
  return (
    <main className="bg-hero-glow flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <GoogleAuthPanel />
    </main>
  )
}
