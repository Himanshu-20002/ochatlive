import { Flame } from 'lucide-react'
import Link from 'next/link'

import { hotGames } from '@/Data/home-dummy-data'
import { cn } from '@/lib/utils'

type HotGamesStripProps = {
  headingId: string
  title: string
  subtitle?: string
  showNewBadge?: boolean
  className?: string
}

export function HotGamesStrip({
  headingId,
  title,
  subtitle = 'Good times, one tap away.',
  showNewBadge = true,
  className,
}: HotGamesStripProps) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between px-4">
        <div className="flex items-center gap-1.5">
          <Flame className="size-5 fill-rose-400 text-rose-500" aria-hidden="true" />
          <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
            {title}
          </h2>
        </div>
        {showNewBadge && (
          <span className="rounded-full bg-surface/90 px-3 py-1 text-[11px] font-bold tracking-wider text-ink-soft shadow-xs">
            NEW
          </span>
        )}
      </div>
      <p className="mt-0.5 px-4 text-xs text-ink-soft">{subtitle}</p>

      <ul className="mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {hotGames.map((game) => (
          <li key={game.id} className="shrink-0">
            <Link
              href={game.href ?? '/dashboard/rooms'}
              className={cn(
                'relative flex h-28 w-36 flex-col justify-end overflow-hidden rounded-2xl bg-linear-to-br p-3 text-surface shadow-card transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                game.gradient,
              )}
            >
              <span aria-hidden="true" className="absolute top-2.5 right-3 text-2xl opacity-85">
                {game.accent}
              </span>
              <span className="text-sm font-bold leading-tight">{game.title}</span>
              <span className="mt-0.5 text-[11px] text-surface/80">{game.subtitle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
