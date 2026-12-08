import { AtSign, Globe, Share2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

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
      <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-16 sm:px-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="flex flex-col gap-6 sm:col-span-2 lg:col-span-1">
          <Link href="/" className="flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
            <Image src="/images/ochat-logo.png" alt="" width={48} height={48} className="size-12 rounded-xl" />
            <span className="font-serif text-3xl font-semibold">OChat</span>
          </Link>
          <p className="font-serif text-xl text-cream italic">Chat • Call • Play • Date</p>
          <div className="flex items-center gap-3" aria-hidden="true">
            {socialPlaceholders.map((placeholder) => {
              const Icon = placeholder.icon

              return (
                <span
                  key={placeholder.label}
                  className="grid size-10 place-items-center rounded-full border border-surface/25 text-surface/60"
                >
                  <Icon className="size-4" />
                </span>
              )
            })}
          </div>
        </div>

        {footerColumns.map((column) => (
          <div key={column.title} className="flex flex-col gap-5">
            <h2 className="text-xs font-semibold tracking-[0.25em] text-cream uppercase">{column.title}</h2>
            <ul className="flex flex-col gap-3">
              {column.links.map((link) => (
                <li key={`${column.title}-${link.label}`}>
                  <Link
                    href={link.href}
                    className="text-sm text-surface/80 underline-offset-4 transition-colors hover:text-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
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
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-5 py-6 text-sm text-surface/75 sm:flex-row sm:px-8">
          <p>© {currentYear} OChat. All rights reserved.</p>
          <BackToTop />
        </div>
      </div>
    </footer>
  )
}
