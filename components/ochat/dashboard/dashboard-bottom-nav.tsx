'use client'

import { CircleUserRound, Clapperboard, House, MessageCircle, Radio, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'

type DashboardTab = {
  href: string
  label: string
  icon: LucideIcon
  elevated?: boolean
}

const dashboardTabs: DashboardTab[] = [
  { href: '/dashboard', label: 'Home', icon: House },
  { href: '/dashboard/rooms', label: 'Room', icon: Radio },
  { href: '/dashboard/reels', label: 'Reels', icon: Clapperboard, elevated: true },
  { href: '/dashboard/chat', label: 'Chat', icon: MessageCircle },
  { href: '/dashboard/profile', label: 'Me', icon: CircleUserRound },
]

export function DashboardBottomNav() {
  const pathname = usePathname()
  const { unreadChatCount } = useDashboardSession()

  return (
    <nav
      aria-label="Dashboard"
      className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-line bg-surface/95 px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),0.65rem)] shadow-card backdrop-blur-md md:mx-auto md:max-w-md"
    >
      <ul className="grid grid-cols-5 items-end gap-1">
        {dashboardTabs.map((tab) => {
          const Icon = tab.icon
          const isActive = pathname === tab.href

          if (tab.elevated) {
            return (
              <li key={tab.href} className="flex justify-center">
                <Link
                  href={tab.href}
                  prefetch
                  aria-label={tab.label}
                  aria-current={isActive ? 'page' : undefined}
                  className="group -mt-6 flex transform-gpu flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span
                    className={cn(
                      'bg-reel-fab relative grid size-14 place-items-center rounded-full text-surface ring-4 ring-surface transition-transform duration-200 group-hover:scale-105 group-active:scale-95',
                      isActive && 'scale-105 ring-lavender-light/80',
                    )}
                  >
                    <Icon className="size-6 stroke-[2.2] drop-shadow-xs" aria-hidden="true" />
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 size-2 rounded-full bg-amber-300 ring-2 ring-white/70"
                    />
                  </span>
                  <span
                    className={cn(
                      'text-[11px] font-semibold transition-colors',
                      isActive ? 'text-plum-text' : 'text-ink-soft',
                    )}
                  >
                    {tab.label}
                  </span>
                </Link>
              </li>
            )
          }

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                prefetch
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex transform-gpu flex-col items-center gap-1 rounded-2xl py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  isActive ? 'font-semibold text-plum-text' : 'text-ink-soft hover:text-ink',
                )}
              >
                <span
                  className={cn(
                    'relative grid h-8 w-12 place-items-center rounded-full transition-colors',
                    isActive && 'bg-lavender-light/60',
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {tab.href === '/dashboard/chat' && unreadChatCount > 0 && (
                    <span
                      aria-label={`${unreadChatCount} unread messages`}
                      className="absolute -top-0.5 right-0.5 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 py-0.2 text-[10px] leading-tight font-extrabold text-white ring-2 ring-surface tabular-nums"
                    >
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </span>
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
