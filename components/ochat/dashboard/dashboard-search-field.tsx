import { Search } from 'lucide-react'

type DashboardSearchFieldProps = {
  label: string
}

export function DashboardSearchField({ label }: DashboardSearchFieldProps) {
  return (
    <label className="flex items-center gap-3 rounded-full bg-surface px-4 py-3 text-ink shadow-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
      <Search className="size-4 shrink-0 text-plum" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        placeholder={label}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-soft"
      />
    </label>
  )
}
