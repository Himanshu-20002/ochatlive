import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type PhoneFrameProps = {
  children: ReactNode
  className?: string
}

export function PhoneFrame({ children, className }: PhoneFrameProps) {
  return (
    <div
      className={cn(
        'aspect-[9/19] w-full rounded-[2.75rem] bg-ink p-2 shadow-phone ring-1 ring-gold/50',
        className,
      )}
    >
      <div className="relative h-full overflow-hidden rounded-[2.25rem] bg-canvas">
        <span
          aria-hidden="true"
          className="absolute top-2 left-1/2 z-20 h-4 w-20 -translate-x-1/2 rounded-full bg-ink"
        />
        {children}
      </div>
    </div>
  )
}
