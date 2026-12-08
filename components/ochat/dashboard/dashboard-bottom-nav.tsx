'use client'

import { House, MessageCircle, Radio, UserRound, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { cn } from '@/lib/utils'

type DashboardTab = {
  href: string
  label: string
  icon: LucideIcon
}

const dashboardTabs: DashboardTab[] = [
  { href: '/dashboard', label: 'Home', icon: House },
  { href: '/dashboard/rooms', label: 'Room', icon: Radio },
  { href: '/dashboard/chat', label: 'Chat', icon: MessageCircle },
  { href: '/dashboard/profile', label: 'Profile', icon: UserRound },
]

export function DashboardBottomNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Dashboard"
      className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-line bg-surface/95 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-card backdrop-blur-md md:mx-auto md:max-w-md"
    >
      <ul className="grid grid-cols-4 gap-1">
        {dashboardTabs.map((tab) => {
          const Icon = tab.icon
          const isActive = pathname === tab.href

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-2xl py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  isActive ? 'font-semibold text-plum-text' : 'text-ink-soft hover:text-ink',
                )}
              >
                <span
                  className={cn(
                    'grid h-8 w-14 place-items-center rounded-full transition-colors',
                    isActive && 'bg-lavender-light/60',
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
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
