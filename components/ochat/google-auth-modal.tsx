'use client'

import { Coins, ShieldCheck, Sparkles, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'

import { completeOnboarding, signInWithGoogleIdToken } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type GoogleAccountsWindow = Window & {
  google?: {
    accounts: {
      id: {
        initialize: (config: {
          client_id: string
          callback: (response: { credential?: string }) => void
        }) => void
        renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
      }
    }
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''

type GoogleAuthPanelProps = {
  onClose?: () => void
  initialMode?: 'signup' | 'login'
}

export function GoogleAuthPanel({ onClose, initialMode = 'signup' }: GoogleAuthPanelProps) {
  const router = useRouter()
  const buttonRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode)
  const [step, setStep] = useState<'google' | 'onboarding'>('google')
  const [gsiReady, setGsiReady] = useState(() =>
    typeof window !== 'undefined' ? Boolean((window as GoogleAccountsWindow).google?.accounts?.id) : false,
  )
  const [loading, setLoading] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [age, setAge] = useState('21')
  const [gender, setGender] = useState<'BOY' | 'GIRL' | 'OTHER'>('OTHER')

  const handleGoogleCredential = useCallback(
    async (response: { credential?: string }) => {
      if (!response.credential) {
        setErrorText('Google did not return a credential.')
        return
      }
      setLoading(true)
      setErrorText(null)
      try {
        const auth = await signInWithGoogleIdToken(response.credential)
        setName(auth.user.name)
        if (auth.needsOnboarding) {
          setStep('onboarding')
        } else {
          onClose?.()
          router.push('/dashboard')
        }
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Unable to sign in with Google')
      } finally {
        setLoading(false)
      }
    },
    [onClose, router],
  )

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !gsiReady || step !== 'google' || !buttonRef.current) return
    const win = window as GoogleAccountsWindow
    if (!win.google?.accounts?.id) return

    win.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
    })

    buttonRef.current.innerHTML = ''
    win.google.accounts.id.renderButton(buttonRef.current, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      width: 280,
      text: mode === 'signup' ? 'signup_with' : 'signin_with',
    })
  }, [gsiReady, step, mode, handleGoogleCredential])

  const handleOnboardingSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const parsedAge = Number(age)
    if (!Number.isInteger(parsedAge) || parsedAge < 18) {
      setErrorText('You must be at least 18 years old to join OChat.')
      return
    }
    setLoading(true)
    setErrorText(null)
    try {
      await completeOnboarding({
        age: parsedAge,
        gender,
        name: name.trim() || undefined,
      })
      onClose?.()
      router.push('/dashboard')
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not complete onboarding')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative w-full max-w-md rounded-t-3xl border border-line bg-surface px-5 pt-4 pb-6 shadow-lavender sm:rounded-3xl sm:p-7">
      {GOOGLE_CLIENT_ID && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={() => setGsiReady(true)}
        />
      )}

      {/* Mobile bottom-sheet handle */}
      <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-line sm:hidden" />

      {/* Top Brand Row + Close Button */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Image src="/images/ochat-logo.png" alt="" width={28} height={28} className="size-7 rounded-lg" />
          <span className="font-serif text-lg font-semibold text-ink">OChat</span>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="grid size-8 place-items-center rounded-full border border-line text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {step === 'google' ? (
        <>
          {/* Mode Toggle: Sign Up / Log In */}
          <div
            role="tablist"
            aria-label="Account mode"
            className="mt-4 grid grid-cols-2 rounded-full border border-line bg-canvas p-1"
          >
            {(
              [
                { id: 'signup', label: 'Sign Up' },
                { id: 'login', label: 'Log In' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => {
                  setMode(tab.id)
                  setErrorText(null)
                }}
                className={cn(
                  'rounded-full py-1.5 text-xs font-bold transition-all',
                  mode === tab.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <h2 className="mt-4 font-serif text-2xl font-medium text-ink sm:text-3xl">
            {mode === 'signup' ? 'Create your OChat account' : 'Welcome back to OChat'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft sm:text-sm">
            {mode === 'signup'
              ? 'One tap with Google creates your profile and unlocks 50 Free Gold Coins.'
              : 'Continue with your Google account to jump straight back into your rooms and wallet.'}
          </p>

          {/* Trust & Bonus Pills */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {mode === 'signup' && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-plum-text">
                <Coins className="size-3.5 text-gold" aria-hidden="true" />
                50 Free Gold Coins
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink-soft">
              <Sparkles className="size-3 text-lavender" aria-hidden="true" />
              18+ Verified Community
            </span>
          </div>

          {errorText && (
            <p role="alert" className="mt-4 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {errorText}
            </p>
          )}

          <div className="mt-5 flex flex-col items-center gap-3">
            {GOOGLE_CLIENT_ID ? (
              <div ref={buttonRef} className="flex min-h-[44px] w-full items-center justify-center" />
            ) : (
              <div className="w-full rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Set <code className="font-bold">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to enable Google Sign-In.
              </div>
            )}

            {loading && <p className="text-xs font-semibold text-ink-soft">Signing you in securely...</p>}

            <div className="mt-1 flex w-full items-center gap-3 text-[11px] text-ink-soft">
              <span className="h-px flex-1 bg-line" />
              <span>or</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <Link
              href="/dashboard"
              onClick={() => onClose?.()}
              className="w-full rounded-full border border-line bg-canvas py-2.5 text-center text-xs font-bold text-ink transition-colors hover:bg-line/50"
            >
              Continue as Guest
            </Link>
          </div>
        </>
      ) : (
        <form onSubmit={handleOnboardingSubmit} className="mt-4 flex flex-col gap-3.5">
          <h2 className="font-serif text-2xl font-medium text-ink">Complete 18+ Profile</h2>
          <p className="text-xs text-ink-soft sm:text-sm">
            Confirm your age and vibe to unlock your 50 Gold Coins and enter live rooms.
          </p>

          {errorText && (
            <p role="alert" className="rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {errorText}
            </p>
          )}

          <label className="flex flex-col gap-1 text-xs font-bold text-ink">
            Display Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-2xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-bold text-ink">
            Age (18+ strictly required)
            <input
              type="number"
              required
              min={18}
              max={100}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="rounded-2xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-ink">Gender (for themed room seats)</span>
            <div className="grid grid-cols-3 gap-2">
              {(['BOY', 'GIRL', 'OTHER'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setGender(option)}
                  className={cn(
                    'rounded-2xl border py-2 text-xs font-bold transition-colors',
                    gender === option
                      ? 'border-lavender bg-lavender text-white'
                      : 'border-line bg-canvas text-ink hover:bg-line/50',
                  )}
                >
                  {option === 'BOY' ? 'Boy' : option === 'GIRL' ? 'Girl' : 'Other'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="bg-brand-primary mt-1 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            {loading ? 'Saving...' : 'Claim 50 Coins & Enter OChat'}
          </button>
        </form>
      )}
    </div>
  )
}
