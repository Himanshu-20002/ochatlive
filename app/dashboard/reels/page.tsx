import { DashboardReels } from '@/components/ochat/dashboard/dashboard-reels'
import { LiveComingSoon } from '@/components/ochat/dashboard/live-coming-soon'

export default function DashboardReelsPage() {
  return (
    <div className="relative flex flex-1 flex-col">
      <div aria-hidden="true" className="pointer-events-none flex-1 select-none opacity-85">
        <DashboardReels />
      </div>
      <LiveComingSoon />
    </div>
  )
}
