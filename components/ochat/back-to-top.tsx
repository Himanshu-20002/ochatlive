'use client'

import { ArrowUp } from 'lucide-react'

export function BackToTop() {
  const handleClick = () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center gap-2 rounded-full border border-surface/30 px-4 py-2 text-sm font-semibold text-surface transition-colors hover:border-surface hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
    >
      Back to top
      <ArrowUp className="size-4" aria-hidden="true" />
    </button>
  )
}
