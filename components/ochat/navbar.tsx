'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Menu, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'
import { ctaButtonVariants, CtaButton } from './cta-button'
import { navLinks } from './site-content'

const navLinkClassName =
  "relative text-sm font-medium text-ink transition-colors after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-300 after:content-[''] hover:text-plum-text hover:after:scale-x-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"

const iconButtonClassName =
  'grid size-11 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-cream/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 12)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (!isMenuOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  const closeMenu = () => setIsMenuOpen(false)

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-50 border-b backdrop-blur-md transition-all duration-300',
          isScrolled ? 'border-line bg-surface/90 shadow-card' : 'border-transparent bg-surface/70',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-5 sm:h-20 sm:px-8">
          <Link
            href="/"
            aria-label="OChat home"
            className="flex items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <Image
              src="/images/ochat-logo.png"
              alt=""
              width={44}
              height={44}
              priority
              className="size-10 rounded-xl sm:size-11"
            />
            <span className="font-serif text-2xl font-semibold tracking-wide text-ink">OChat</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 xl:flex">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className={navLinkClassName}>
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="hidden text-sm font-semibold text-plum-text transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:inline-flex"
            >
              Log In
            </Link>
            <CtaButton href="/signup" className="px-5 py-2.5">
              Get Started
            </CtaButton>
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
              aria-label="Open menu"
              className={cn(iconButtonClassName, 'xl:hidden')}
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            key="menu-backdrop"
            aria-hidden="true"
            onClick={closeMenu}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[2px] xl:hidden"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            key="menu-drawer"
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="fixed inset-y-0 right-0 z-50 flex w-[min(22rem,88vw)] flex-col gap-8 overflow-y-auto bg-surface px-6 py-6 shadow-lavender xl:hidden"
          >
            <div className="flex items-center justify-between">
              <span className="font-serif text-2xl font-semibold text-ink">Menu</span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label="Close menu"
                autoFocus
                className={iconButtonClassName}
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile" className="flex flex-col">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="group flex min-h-14 items-center justify-between border-b border-line font-serif text-2xl text-ink transition-colors hover:text-plum-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  {link.label}
                  <ArrowRight
                    className="size-5 text-plum transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </nav>

            <div className="mt-auto flex flex-col gap-3">
              <Link
                href="/dashboard"
                onClick={closeMenu}
                className={cn(ctaButtonVariants({ variant: 'secondary' }), 'w-full')}
              >
                Log In
              </Link>
              <Link
                href="/signup"
                onClick={closeMenu}
                className={cn(ctaButtonVariants({ variant: 'primary' }), 'w-full')}
              >
                Get Started
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
