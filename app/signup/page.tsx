import { GoogleAuthPanel } from '@/components/ochat/google-auth-modal'

export default function SignupPage() {
  return (
    <main className="min-h-dvh w-full overflow-x-clip">
      <GoogleAuthPanel autoRedirectIfLoggedIn />
    </main>
  )
}
