'use client'

import { AlertTriangle, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useEffect } from 'react'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[dashboard] boundary caught error:', error)
  }, [error])

  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-rose-100 text-rose-600">
        <AlertTriangle className="size-7" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-serif text-xl font-semibold text-ink">
        Something went wrong
      </h2>
      <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-ink-soft">
        We hit an unexpected snag loading this view. Tap retry to recover without losing your session.
      </p>
      <div className="mt-5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-lavender to-plum-text px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition active:scale-95"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Try Again
        </button>
        <Link
          href="/dashboard"
          className="rounded-full border border-line bg-surface px-5 py-2.5 text-xs font-bold text-ink transition hover:bg-canvas"
        >
          Go Home
        </Link>
      </div>
    </div>
  )
}
