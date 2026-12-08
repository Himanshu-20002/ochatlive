import { Bell, ChevronRight, LifeBuoy, LogOut, Pencil, ShieldCheck, type LucideIcon } from 'lucide-react'
import Link from 'next/link'

import { Avatar } from '@/components/ochat/avatar'
import { profileInterests, profileStats } from '@/Data/dashboard-data'

type SettingsItem = {
  label: string
  icon: LucideIcon
}

const settingsItems: SettingsItem[] = [
  { label: 'Edit profile', icon: Pencil },
  { label: 'Privacy and safety', icon: ShieldCheck },
  { label: 'Notifications', icon: Bell },
  { label: 'Help centre', icon: LifeBuoy },
]

export function DashboardProfile() {
  return (
    <>
      <section aria-labelledby="profile-heading">
        <div aria-hidden="true" className="h-40 bg-brand-plum" />
        <div className="-mt-14 flex flex-col items-center gap-2 px-5 text-center">
          <Avatar initial="A" tone="plum" size="xl" className="size-28 text-4xl ring-4 ring-canvas" />
          <h1 id="profile-heading" className="font-serif text-3xl font-semibold">
            Amara, 27
          </h1>
          <p className="text-sm text-ink-soft">Lisbon · Music lover and coffee dates</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-soft">
            Here for good conversations, live music nights and the occasional board game.
          </p>
        </div>
      </section>

      <dl className="mx-5 mt-6 grid grid-cols-3 gap-3 rounded-3xl bg-surface p-4 text-center shadow-card">
        {profileStats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1">
            <dt className="text-xs text-ink-soft">{stat.label}</dt>
            <dd className="font-serif text-2xl font-semibold">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="interests-heading" className="px-5 pt-7">
        <h2 id="interests-heading" className="font-serif text-xl font-semibold">
          Interests
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {profileInterests.map((interest) => (
            <li key={interest} className="rounded-full bg-lavender-light/50 px-3 py-1.5 text-xs text-plum-text">
              {interest}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="account-heading" className="px-5 pt-7 pb-4">
        <h2 id="account-heading" className="font-serif text-xl font-semibold">
          Account
        </h2>
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-3xl bg-surface shadow-card">
          {settingsItems.map((item) => {
            const Icon = item.icon

            return (
              <li key={item.label}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <Icon className="size-4 text-plum" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>

        <Link
          href="/"
          className="mt-4 flex items-center justify-center gap-2 rounded-full border border-line py-3 text-sm font-semibold text-plum-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Exit dashboard
        </Link>
      </section>
    </>
  )
}
