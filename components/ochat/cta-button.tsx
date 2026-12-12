import Link from 'next/link'
import type { ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

export const ctaButtonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold tracking-wide transition-all duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring active:translate-y-0 motion-reduce:transform-none sm:px-6 sm:py-3 sm:text-sm',
  {
    variants: {
      variant: {
        primary: 'bg-lavender text-surface shadow-lavender hover:brightness-95',
        secondary: 'border border-plum/40 bg-surface text-plum-text hover:border-plum hover:bg-cream/60',
        light: 'bg-surface text-plum-text shadow-card hover:bg-cream',
      },
    },
    defaultVariants: {
      variant: 'primary',
    },
  },
)

type CtaButtonProps = VariantProps<typeof ctaButtonVariants> & {
  href?: string
  onClick?: () => void
  children: ReactNode
  className?: string
}

export function CtaButton({ href, onClick, children, variant, className }: CtaButtonProps) {
  if (onClick && !href) {
    return (
      <button type="button" onClick={onClick} className={cn(ctaButtonVariants({ variant }), className)}>
        {children}
      </button>
    )
  }

  return (
    <Link href={href ?? '/dashboard'} className={cn(ctaButtonVariants({ variant }), className)}>
      {children}
    </Link>
  )
}
