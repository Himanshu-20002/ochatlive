'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Coins, Heart, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  completeGoogleRedirectSignIn,
  getCachedSession,
  getSavedProfiles,
  getStoredAuthToken,
  removeSavedProfile,
  resumeSavedProfile,
  signInWithGoogleIdToken,
  type SavedProfileEntry,
} from '@/lib/auth-client'
import { BRAND } from '@/lib/brand'
import { resolveApiMediaUrl } from '@/lib/moments-client'
import { cn } from '@/lib/utils'
import { ImmersiveOnboarding } from './immersive-onboarding'

type GoogleAccountsWindow = Window & {
  google?: {
    accounts: {
      id: {
        initialize: (config: {
          client_id: string
          callback: (response: { credential?: string }) => void
          ux_mode?: 'popup' | 'redirect'
          login_uri?: string
          use_fedcm_for_prompt?: boolean
          use_fedcm_for_button?: boolean
        }) => void
        renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
      }
    }
  }
}

let gsiInitializedForClientId: string | null = null
let activeGoogleCredentialHandler: ((response: { credential?: string }) => void) | null = null

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
const FALLBACK_AVATAR = '/images/avatars/boy-1.webp'

const FLOATING_HEARTS = [
  { id: 'h1', left: '10%', size: 16, delay: 0, duration: 11 },
  { id: 'h2', left: '26%', size: 12, delay: 2.2, duration: 13 },
  { id: 'h3', left: '72%', size: 18, delay: 1.1, duration: 12 },
  { id: 'h4', left: '86%', size: 14, delay: 3.4, duration: 10 },
  { id: 'h5', left: '48%', size: 11, delay: 4.5, duration: 14 },
] as const

type GoogleAuthPanelProps = {
  onClose?: () => void
  initialMode?: 'signup' | 'login'
  autoRedirectIfLoggedIn?: boolean
}

export function GoogleAuthPanel({
  onClose,
  initialMode = 'signup',
  autoRedirectIfLoggedIn = false,
}: GoogleAuthPanelProps) {
  const router = useRouter()
  const [buttonEl, setButtonEl] = useState<HTMLDivElement | null>(null)

  const [savedProfiles, setSavedProfiles] = useState<SavedProfileEntry[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [view, setView] = useState<'saved' | 'google'>('google')
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode)
  const [step, setStep] = useState<'auth' | 'onboarding'>('auth')
  const [hydrated, setHydrated] = useState(false)
  const [isTabHidden, setIsTabHidden] = useState(false)

  const [gsiReady, setGsiReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resumingId, setResumingId] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const [name, setName] = useState('')

  // Detect Google GSI script availability reliably (handles cached script & client navigation)
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || gsiReady) return
    const check = () => {
      if ((window as GoogleAccountsWindow).google?.accounts?.id) {
        setGsiReady(true)
        return true
      }
      return false
    }
    if (check()) return
    let attempts = 0
    const timer = window.setInterval(() => {
      attempts += 1
      if (check() || attempts >= 60) {
        window.clearInterval(timer)
      }
    }, 150)
    return () => window.clearInterval(timer)
  }, [gsiReady])

  // Hydrate remembered 1-year profiles, handle popup-free Google redirect callback, or auto-enter dashboard
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const isGoogleCallback = params.get('google_callback') === '1'
    const authError = params.get('auth_error')

    if (authError) {
      setErrorText(authError)
      setView('google')
      window.history.replaceState({}, '', window.location.pathname)
      setSavedProfiles(getSavedProfiles())
      setHydrated(true)
      return
    }

    if (isGoogleCallback) {
      window.history.replaceState({}, '', window.location.pathname)
      setView('google')
      setLoading(true)
      setHydrated(true)
      completeGoogleRedirectSignIn()
        .then((auth) => {
          setName(auth.user.name)
          if (auth.needsOnboarding) {
            setStep('onboarding')
          } else {
            onClose?.()
            router.replace('/dashboard')
          }
        })
        .catch((err) => {
          setErrorText(err instanceof Error ? err.message : 'Unable to complete Google sign-in')
        })
        .finally(() => {
          setLoading(false)
        })
      return
    }

    const token = getStoredAuthToken()
    const cached = getCachedSession()
    if (autoRedirectIfLoggedIn && token && cached?.user?.isAdultVerified) {
      router.replace('/dashboard')
      return
    }

    const profiles = getSavedProfiles()
    setSavedProfiles(profiles)
    if (profiles.length > 0) {
      setSelectedProfileId(profiles[0].userId)
      setView('saved')
    } else {
      setView('google')
    }
    setHydrated(true)
  }, [autoRedirectIfLoggedIn, onClose, router])

  // Pause ambient GPU animations when browser tab is hidden
  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Ensure browser Back from standalone /signup always lands on the landing page (/)
  useEffect(() => {
    if (!autoRedirectIfLoggedIn) return
    window.history.pushState({ ochatSignupGuard: true }, '', window.location.href)
    const onPopState = () => {
      router.replace('/')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [autoRedirectIfLoggedIn, router])

  const selectedProfile =
    savedProfiles.find((p) => p.userId === selectedProfileId) ?? savedProfiles[0] ?? null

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

  const handleContinueSaved = useCallback(
    async (profile: SavedProfileEntry) => {
      setResumingId(profile.userId)
      setErrorText(null)
      try {
        const result = await resumeSavedProfile(profile.userId)
        if (result.status === 'expired') {
          const remaining = getSavedProfiles()
          setSavedProfiles(remaining)
          setSelectedProfileId(remaining[0]?.userId ?? null)
          if (remaining.length === 0) setView('google')
          setErrorText('That saved session expired. Sign in with Google to reconnect.')
          return
        }

        if (result.status === 'network_error') {
          setErrorText('Server is waking up or unreachable right now. Please tap Continue again.')
          return
        }

        if (result.needsOnboarding) {
          setName(result.user.name)
          setStep('onboarding')
          return
        }

        onClose?.()
        router.push('/dashboard')
      } catch {
        setErrorText('Could not connect right now. Please try again.')
      } finally {
        setResumingId(null)
      }
    },
    [onClose, router],
  )

  const handleForgetProfile = useCallback((userId: string) => {
    const remaining = removeSavedProfile(userId)
    setSavedProfiles(remaining)
    if (remaining.length === 0) {
      setSelectedProfileId(null)
      setView('google')
    } else {
      setSelectedProfileId((prev) => (prev === userId ? remaining[0].userId : prev))
    }
  }, [])

  // Keep module-level credential handler synced so GSI only initializes once cleanly
  const credentialRef = useRef(handleGoogleCredential)
  credentialRef.current = handleGoogleCredential

  // Mount Google Sign-In button the instant both GSI is ready AND the button DOM node is mounted
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !gsiReady || step !== 'auth' || view !== 'google' || !buttonEl) return
    const win = window as GoogleAccountsWindow
    if (!win.google?.accounts?.id) return

    activeGoogleCredentialHandler = (res) => {
      void credentialRef.current(res)
    }

    if (gsiInitializedForClientId !== GOOGLE_CLIENT_ID) {
      const isHttps = window.location.protocol === 'https:'
      win.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res) => activeGoogleCredentialHandler?.(res),
        ...(isHttps
          ? {
              ux_mode: 'redirect',
              login_uri: `${window.location.origin}/api/auth/google/callback`,
            }
          : {
              ux_mode: 'popup',
            }),
      })
      gsiInitializedForClientId = GOOGLE_CLIENT_ID
    }

    buttonEl.innerHTML = ''
    win.google.accounts.id.renderButton(buttonEl, {
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      width: 300,
      text: mode === 'signup' ? 'signup_with' : 'signin_with',
    })
  }, [gsiReady, step, view, mode, buttonEl])

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-[#160921] text-white selection:bg-rose-400/40">
      {GOOGLE_CLIENT_ID && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={() => setGsiReady(true)}
        />
      )}

      {/* Infinity Romantic Mesh Gradient & Animated Ambient Orbs */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 18% 18%, rgba(236, 72, 153, 0.34), transparent 46%), radial-gradient(circle at 84% 24%, rgba(168, 85, 247, 0.36), transparent 48%), radial-gradient(circle at 50% 88%, rgba(244, 114, 182, 0.24), transparent 52%), linear-gradient(165deg, #1b0929 0%, #2b0f3f 48%, #1a0b24 100%)',
          }}
        />

        {/* Breathing Aurora Orbs */}
        <motion.div
          animate={
            isTabHidden
              ? undefined
              : {
                  scale: [1, 1.18, 1],
                  x: [0, 24, 0],
                  y: [0, -18, 0],
                }
          }
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="will-change-transform absolute -top-24 -left-20 size-80 rounded-full bg-fuchsia-500/25 blur-3xl"
        />
        <motion.div
          animate={
            isTabHidden
              ? undefined
              : {
                  scale: [1, 1.22, 1],
                  x: [0, -26, 0],
                  y: [0, 22, 0],
                }
          }
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="will-change-transform absolute top-1/3 -right-24 size-96 rounded-full bg-rose-500/22 blur-3xl"
        />
        <motion.div
          animate={
            isTabHidden
              ? undefined
              : {
                  scale: [1, 1.14, 1],
                  y: [0, -20, 0],
                }
          }
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut', delay: 3 }}
          className="will-change-transform absolute -bottom-24 left-1/4 size-80 rounded-full bg-violet-500/25 blur-3xl"
        />

        {/* Subtle Rising Heart Sparks */}
        {!isTabHidden &&
          FLOATING_HEARTS.map((heart) => (
            <motion.div
              key={heart.id}
              initial={{ y: '105vh', opacity: 0, scale: 0.7 }}
              animate={{
                y: '-10vh',
                opacity: [0, 0.32, 0.22, 0],
                scale: [0.7, 1, 0.9],
              }}
              transition={{
                duration: heart.duration,
                repeat: Infinity,
                delay: heart.delay,
                ease: 'linear',
              }}
              style={{ left: heart.left }}
              className="will-change-transform absolute top-0 text-rose-300/60"
            >
              <Heart style={{ width: heart.size, height: heart.size }} className="fill-current" />
            </motion.div>
          ))}
      </div>

      {/* Top Edgeless Navigation Bar */}
      <header className="relative z-10 flex w-full items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-2 sm:mx-auto sm:max-w-md">
        <div className="flex items-center gap-2.5">
          {step === 'auth' && view === 'google' && savedProfiles.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setView('saved')
                setErrorText(null)
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:bg-white/20"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Saved profile
            </button>
          ) : (
            <>
              <Link
                href="/"
                onClick={() => onClose?.()}
                aria-label="Back to home"
                className="grid size-9 place-items-center rounded-full bg-white/10 text-white/85 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/"
                onClick={() => onClose?.()}
                className="flex items-center gap-2 transition-opacity hover:opacity-90"
              >
                <Image
                  src={BRAND.logoPath}
                  alt={BRAND.name}
                  width={30}
                  height={30}
                  className="size-7.5 object-contain"
                />
                <span className="font-serif text-xl font-semibold tracking-tight text-white">{BRAND.name}</span>
              </Link>
            </>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="grid size-9 place-items-center rounded-full bg-white/10 text-white/85 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>

      {/* Main Centered Edgeless Content */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:mx-auto sm:w-full sm:max-w-md">
        {step === 'onboarding' ? (
          <div className="w-full rounded-[28px] bg-surface/96 p-5 text-ink shadow-2xl backdrop-blur-xl">
            <ImmersiveOnboarding
              initialName={name}
              onComplete={() => {
                onClose?.()
                router.push('/dashboard')
              }}
            />
          </div>
        ) : !hydrated ? (
          <div className="flex flex-col items-center gap-3">
            <span className="size-7 animate-spin rounded-full border-2 border-rose-300 border-t-transparent" />
            <p className="text-xs font-medium text-white/70">Warming up your vibe...</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {view === 'saved' && selectedProfile ? (
              <motion.section
                key="saved-profile-view"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full flex-col items-center text-center"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-rose-200 backdrop-blur-md">
                  <Sparkles className="size-3 text-rose-300" aria-hidden="true" />
                  Welcome back to {BRAND.name}
                </span>

                {/* Glowing Dating Aura Avatar */}
                <div className="relative mt-7 flex items-center justify-center">
                  <motion.span
                    aria-hidden="true"
                    animate={isTabHidden ? undefined : { scale: [1, 1.14, 1], opacity: [0.55, 0.2, 0.55] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="will-change-transform absolute size-36 rounded-full bg-gradient-to-tr from-rose-500/45 via-fuchsia-400/40 to-amber-300/35 blur-md"
                  />
                  <div className="relative size-28 overflow-hidden rounded-full ring-2 ring-white/50 shadow-[0_12px_40px_rgba(244,63,94,0.38)]">
                    <img
                      src={resolveApiMediaUrl(selectedProfile.avatarUrl) || FALLBACK_AVATAR}
                      alt={selectedProfile.name}
                      loading="eager"
                      decoding="sync"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.dataset.fallbackApplied) return
                        e.currentTarget.dataset.fallbackApplied = '1'
                        e.currentTarget.src = FALLBACK_AVATAR
                      }}
                      className="size-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleForgetProfile(selectedProfile.userId)}
                    title="Forget this profile on this browser"
                    aria-label={`Remove ${selectedProfile.name} from saved profiles`}
                    className="absolute -top-1 -right-1 grid size-7 place-items-center rounded-full bg-black/55 text-white/80 backdrop-blur-md transition hover:bg-rose-600 hover:text-white"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* User Identity & Dating Zone */}
                <h1 className="mt-5 font-serif text-3xl font-medium tracking-tight text-white">
                  {selectedProfile.name}
                </h1>
                <div className="mt-2 flex items-center justify-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-3 py-1 text-rose-100 backdrop-blur-md">
                    <Heart className="size-3 fill-rose-300 text-rose-300" aria-hidden="true" />
                    {selectedProfile.zone}
                  </span>
                  <span className="rounded-full bg-white/12 px-2.5 py-1 text-white/85 backdrop-blur-md">
                    Lv. {selectedProfile.level}
                  </span>
                </div>

                {errorText && (
                  <p
                    role="alert"
                    className="mt-4 w-full rounded-[16px] bg-rose-500/20 px-4 py-2.5 text-xs font-medium text-rose-100 backdrop-blur-md"
                  >
                    {errorText}
                  </p>
                )}

                {/* 1-Tap Continue CTA */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  disabled={resumingId !== null}
                  onClick={() => void handleContinueSaved(selectedProfile)}
                  className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-500 px-6 py-4 text-sm font-bold text-white shadow-[0_14px_34px_rgba(236,72,153,0.42)] transition hover:brightness-110 disabled:opacity-60"
                >
                  {resumingId === selectedProfile.userId ? (
                    <>
                      <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Entering your vibe...
                    </>
                  ) : (
                    <>
                      Continue as {selectedProfile.name}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </motion.button>

                {/* Switch between multiple remembered profiles (if >1 saved) */}
                {savedProfiles.length > 1 && (
                  <div className="mt-5 flex w-full flex-col items-center gap-2">
                    <span className="text-[11px] font-medium text-white/55">Saved on this browser</span>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {savedProfiles.map((profile) => {
                        const isSelected = profile.userId === selectedProfile.userId
                        return (
                          <button
                            key={profile.userId}
                            type="button"
                            onClick={() => {
                              setSelectedProfileId(profile.userId)
                              setErrorText(null)
                            }}
                            className={cn(
                              'flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-xs font-semibold backdrop-blur-md transition',
                              isSelected
                                ? 'bg-white/22 text-white ring-1 ring-rose-300/70'
                                : 'bg-white/8 text-white/75 hover:bg-white/14',
                            )}
                          >
                            <img
                              src={resolveApiMediaUrl(profile.avatarUrl) || FALLBACK_AVATAR}
                              alt=""
                              loading="eager"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                if (e.currentTarget.dataset.fallbackApplied) return
                                e.currentTarget.dataset.fallbackApplied = '1'
                                e.currentTarget.src = FALLBACK_AVATAR
                              }}
                              className="size-6 rounded-full object-cover"
                            />
                            <span className="max-w-[96px] truncate">{profile.name}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Secondary CTA: Create or Login with another account */}
                <button
                  type="button"
                  onClick={() => {
                    setView('google')
                    setErrorText(null)
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3.5 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:bg-white/18"
                >
                  <UserPlus className="size-4 text-rose-200" aria-hidden="true" />
                  Create or login with another account
                </button>
              </motion.section>
            ) : (
              <motion.section
                key="google-auth-view"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full flex-col items-center text-center"
              >
                {/* Romantic Brand Crest */}
                <div className="relative flex size-20 items-center justify-center">
                  <motion.span
                    aria-hidden="true"
                    animate={isTabHidden ? undefined : { scale: [1, 1.18, 1], opacity: [0.5, 0.2, 0.5] }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                    className="will-change-transform absolute inset-0 rounded-full bg-gradient-to-tr from-rose-500/45 to-fuchsia-400/45 blur-lg"
                  />
                  <div className="relative grid size-18 place-items-center rounded-full bg-white/12 ring-1 ring-white/25 backdrop-blur-xl">
                    <Image
                      src={BRAND.logoPath}
                      alt={BRAND.name}
                      width={42}
                      height={42}
                      className="size-10 object-contain"
                    />
                  </div>
                </div>

                {/* Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Account mode"
                  className="mt-6 grid w-56 grid-cols-2 rounded-full bg-white/10 p-1 backdrop-blur-md"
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
                        mode === tab.id
                          ? 'bg-gradient-to-r from-rose-500 to-fuchsia-500 text-white shadow-sm'
                          : 'text-white/70 hover:text-white',
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <h1 className="mt-6 font-serif text-3xl leading-tight font-medium tracking-tight text-white sm:text-4xl">
                  {mode === 'signup' ? 'Real voices. Real sparks.' : 'Your vibe is waiting.'}
                </h1>
                <p className="mt-2.5 max-w-xs text-xs leading-relaxed text-white/72 sm:text-sm">
                  {mode === 'signup'
                    ? 'Join live voice lounges, meet new people, and feel the spark.'
                    : 'Jump straight back into your rooms, chats, and matches.'}
                </p>

                {/* Perks & Trust Pills */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {mode === 'signup' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/18 px-3 py-1 text-[11px] font-bold text-amber-200 backdrop-blur-md">
                      <Coins className="size-3.5 text-amber-300" aria-hidden="true" />
                      50 Free Gold Coins
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-md">
                    <ShieldCheck className="size-3.5 text-rose-300" aria-hidden="true" />
                    18+ Verified Community
                  </span>
                </div>

                {errorText && (
                  <p
                    role="alert"
                    className="mt-5 w-full rounded-[16px] bg-rose-500/20 px-4 py-2.5 text-xs font-medium text-rose-100 backdrop-blur-md"
                  >
                    {errorText}
                  </p>
                )}

                {/* Google Sign-In Floating Action */}
                <div className="mt-7 flex w-full flex-col items-center gap-3">
                  {GOOGLE_CLIENT_ID ? (
                    <div className="flex min-h-[46px] w-full flex-col items-center justify-center">
                      <div
                        ref={setButtonEl}
                        className="flex min-h-[46px] w-full items-center justify-center rounded-full"
                      />
                      {!gsiReady && (
                        <p className="mt-1 inline-flex items-center gap-2 text-xs text-white/65">
                          <span className="size-3 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                          Loading Google Sign-In...
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="w-full rounded-[18px] bg-amber-500/20 p-3 text-xs text-amber-100 backdrop-blur-md">
                      Set <code className="font-bold">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to enable Google Sign-In.
                    </div>
                  )}

                  {loading && (
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-rose-200">
                      <span className="size-3.5 animate-spin rounded-full border-2 border-rose-200 border-t-transparent" />
                      Signing you in securely...
                    </p>
                  )}
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
