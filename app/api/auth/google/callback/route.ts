import { NextRequest, NextResponse } from 'next/server'

const HANDOFF_COOKIE = 'ochat_google_handoff'

function getBackendBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '')
  if (configured) {
    return /^https?:\/\//i.test(configured) ? configured : `https://${configured}`
  }
  return 'http://localhost:4000'
}

function redirectToSignupError(request: NextRequest, message: string) {
  const url = new URL('/signup', request.url)
  url.searchParams.set('auth_error', message)
  return NextResponse.redirect(url, 303)
}

/**
 * Receives Google Identity Services `ux_mode: 'redirect'` POST form callback,
 * exchanges the Google ID token with the OchatLive backend, stores the JWT in a
 * short-lived HttpOnly cookie, and redirects cleanly back to /signup?google_callback=1.
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const credential = formData.get('credential')
    const csrfBody = formData.get('g_csrf_token')
    const csrfCookie = request.cookies.get('g_csrf_token')?.value

    if (csrfCookie && typeof csrfBody === 'string' && csrfCookie !== csrfBody) {
      return redirectToSignupError(request, 'Security check failed. Please try signing in again.')
    }

    if (typeof credential !== 'string' || credential.length < 20) {
      return redirectToSignupError(request, 'Google did not return a valid sign-in credential.')
    }

    const backendUrl = getBackendBaseUrl()
    const authRes = await fetch(`${backendUrl}/api/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: credential }),
      cache: 'no-store',
    })

    const data = await authRes.json().catch(() => ({}))
    if (!authRes.ok || typeof data.accessToken !== 'string') {
      const errMsg =
        typeof data.message === 'string'
          ? data.message
          : typeof data.error === 'string'
            ? data.error
            : 'Google sign-in failed. Please try again.'
      return redirectToSignupError(request, errMsg)
    }

    const redirectUrl = new URL('/signup', request.url)
    redirectUrl.searchParams.set('google_callback', '1')

    const response = NextResponse.redirect(redirectUrl, 303)
    const handoffPayload = JSON.stringify({
      accessToken: data.accessToken,
      needsOnboarding: Boolean(data.needsOnboarding),
    })

    response.cookies.set(HANDOFF_COOKIE, handoffPayload, {
      httpOnly: true,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      path: '/api/auth/google/callback',
      maxAge: 120,
    })

    return response
  } catch {
    return redirectToSignupError(request, 'Unable to reach sign-in server. Please try again.')
  }
}

/**
 * One-time client handoff: consumes and clears the HttpOnly handoff cookie,
 * loads the full user profile + wallet from the backend, and returns AuthResponse JSON.
 */
export async function GET(request: NextRequest) {
  const raw = request.cookies.get(HANDOFF_COOKIE)?.value
  if (!raw) {
    return NextResponse.json({ error: 'Sign-in session expired. Please try again.' }, { status: 401 })
  }

  let parsed: { accessToken?: string; needsOnboarding?: boolean }
  try {
    parsed = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'Invalid sign-in handoff.' }, { status: 400 })
  }

  if (!parsed.accessToken) {
    return NextResponse.json({ error: 'Missing access token.' }, { status: 401 })
  }

  const backendUrl = getBackendBaseUrl()
  const meRes = await fetch(`${backendUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${parsed.accessToken}` },
    cache: 'no-store',
  })

  const meData = await meRes.json().catch(() => ({}))
  if (!meRes.ok || !meData.user) {
    const fail = NextResponse.json(
      { error: meData.error ?? 'Could not load your account after sign-in.' },
      { status: meRes.status || 500 },
    )
    fail.cookies.delete({ name: HANDOFF_COOKIE, path: '/api/auth/google/callback' })
    return fail
  }

  const finalToken =
    typeof meData.refreshedToken === 'string' ? meData.refreshedToken : parsed.accessToken

  const res = NextResponse.json({
    user: meData.user,
    wallet: meData.wallet ?? null,
    needsOnboarding:
      Boolean(parsed.needsOnboarding) ||
      !meData.user.isAdultVerified ||
      (meData.user.photos?.length ?? 0) === 0,
    accessToken: finalToken,
  })
  res.cookies.delete({ name: HANDOFF_COOKIE, path: '/api/auth/google/callback' })
  return res
}
