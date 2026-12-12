import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { DashboardBottomNav } from '@/components/ochat/dashboard/dashboard-bottom-nav'
import { DashboardPreloader } from '@/components/ochat/dashboard/dashboard-preloader'
import { DashboardSessionProvider } from '@/components/ochat/dashboard/dashboard-session-provider'

export const metadata: Metadata = {
  title: 'Dashboard | OChat',
  description: 'Your OChat home for people, live rooms, messages and your profile.',
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="flex min-h-dvh w-full flex-col bg-canvas md:mx-auto md:max-w-md md:shadow-lavender">
        <DashboardSessionProvider>
          <DashboardPreloader />
          <main className="flex flex-1 flex-col overflow-x-clip pb-28">{children}</main>
          <DashboardBottomNav />
        </DashboardSessionProvider>
      </div>
    </div>
  )
}
