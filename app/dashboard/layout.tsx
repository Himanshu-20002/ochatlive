import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { DashboardBottomNav } from '@/components/ochat/dashboard/dashboard-bottom-nav'
import { DashboardPreloader } from '@/components/ochat/dashboard/dashboard-preloader'
import { DashboardSessionProvider } from '@/components/ochat/dashboard/dashboard-session-provider'
import { EventPopupQueue } from '@/components/ochat/dashboard/event-popup-queue'
import { MomentsProvider } from '@/components/ochat/dashboard/moments/moments-provider'
import { MomentsSheetsHost } from '@/components/ochat/dashboard/moments/moments-sheets-host'
import { ActiveRoomProvider } from '@/components/ochat/dashboard/rooms/shared/active-room-provider'
import { MinimizedRoomBar } from '@/components/ochat/dashboard/rooms/shared/minimized-room-bar'
import { UserProfileSheetProvider } from '@/components/ochat/dashboard/user-profile-sheet'
import { BRAND } from '@/lib/brand'

export const metadata: Metadata = {
  title: `Dashboard | ${BRAND.name}`,
  description: `Your ${BRAND.name} home for people, live rooms, messages and your profile.`,
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="flex min-h-dvh w-full flex-col bg-canvas md:mx-auto md:max-w-md md:shadow-lavender">
        <DashboardSessionProvider>
          <UserProfileSheetProvider>
            <ActiveRoomProvider>
              <MomentsProvider>
                <DashboardPreloader />
                <EventPopupQueue />
                <main className="flex flex-1 flex-col overflow-x-clip pb-28">{children}</main>
                <MomentsSheetsHost />
                <MinimizedRoomBar />
                <DashboardBottomNav />
              </MomentsProvider>
            </ActiveRoomProvider>
          </UserProfileSheetProvider>
        </DashboardSessionProvider>
      </div>
    </div>
  )
}
