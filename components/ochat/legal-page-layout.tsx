import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

type LegalPageLayoutProps = {
  title: string
  subtitle: string
  lastUpdated: string
  children: ReactNode
}

export function LegalPageLayout({ title, subtitle, lastUpdated, children }: LegalPageLayoutProps) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/images/ochat-logo.png" alt="" width={36} height={36} className="size-9 object-contain" />
            <span className="font-serif text-xl font-semibold text-ink">OchatLive</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-plum-text transition-colors hover:bg-cream/50"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8 sm:py-14">
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-10">
          <p className="text-xs font-bold tracking-wider text-plum-text uppercase">Last updated: {lastUpdated}</p>
          <h1 className="mt-2 font-serif text-3xl font-medium text-ink sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">{subtitle}</p>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink/85">{children}</div>
        </div>
      </main>
    </div>
  )
}
