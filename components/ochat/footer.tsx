import { AtSign, Globe, Share2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { BRAND } from '@/lib/brand'
import { BackToTop } from './back-to-top'
import { footerColumns } from './site-content'

const socialPlaceholders = [
  { icon: Globe, label: 'Website' },
  { icon: AtSign, label: 'Handle' },
  { icon: Share2, label: 'Share' },
]

export function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="bg-night-deep text-surface">
      <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-8 px-4 py-12 sm:gap-12 sm:px-8 sm:py-16 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="col-span-2 flex flex-col gap-4 sm:gap-6 lg:col-span-1">
          <Link href="/" className="flex w-fit items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold sm:gap-3">
            <Image src={BRAND.logoPath} alt="" width={48} height={48} className="size-10 object-contain sm:size-12" />
            <span className="font-serif text-2xl font-semibold sm:text-3xl">{BRAND.name}</span>
          </Link>
          <p className="font-serif text-lg text-cream italic sm:text-xl">{BRAND.tagline}</p>
          <div className="flex items-center gap-2.5 sm:gap-3" aria-hidden="true">
            {socialPlaceholders.map((placeholder) => {
              const Icon = placeholder.icon

              return (
                <span
                  key={placeholder.label}
                  className="grid size-9 place-items-center rounded-full border border-surface/25 text-surface/60 sm:size-10"
                >
                  <Icon className="size-4" />
                </span>
              )
            })}
          </div>
        </div>

        {footerColumns.map((column) => (
          <div key={column.title} className="flex flex-col gap-3 sm:gap-5">
            <h2 className="text-[11px] font-semibold tracking-[0.22em] text-cream uppercase sm:text-xs sm:tracking-[0.25em]">
              {column.title}
            </h2>
            <ul className="flex flex-col gap-2 sm:gap-3">
              {column.links.map((link) => (
                <li key={`${column.title}-${link.label}`}>
                  <Link
                    href={link.href}
                    className="text-xs text-surface/80 underline-offset-4 transition-colors hover:text-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold sm:text-sm"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-surface/15">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-surface/75 sm:flex-row sm:gap-4 sm:px-8 sm:py-6 sm:text-sm">
          <p>© {currentYear} {BRAND.name}. All rights reserved.</p>
          <BackToTop />
        </div>
      </div>
    </footer>
  )
}
