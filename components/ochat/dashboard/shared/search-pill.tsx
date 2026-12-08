import { Search } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type SearchPillProps = {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  rightSlot?: ReactNode
  className?: string
}

export function SearchPill({
  id,
  label,
  placeholder,
  value,
  onChange,
  rightSlot,
  className,
}: SearchPillProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-full border-2 border-white/90 bg-surface/95 p-1.5 pl-2 shadow-[0_4px_0_rgba(121,111,152,0.28),0_10px_22px_rgba(121,111,152,0.16)] transition-all focus-within:border-lavender focus-within:shadow-[0_4px_0_rgba(138,139,196,0.45),0_0_0_3px_rgba(236,72,153,0.16)]',
        !rightSlot && 'pr-4',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-canvas text-plum shadow-inner"
      >
        <Search className="size-4 stroke-[2.5]" />
      </span>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-soft"
      />
      {rightSlot}
    </div>
  )
}
