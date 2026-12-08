import { MessageCircle } from 'lucide-react'

import { DashboardSearchField } from './dashboard-search-field'

export function DashboardChat() {
  return (
    <>
      <header className="px-5 pt-8">
        <p className="text-xs tracking-[0.2em] text-plum-text uppercase">Inbox</p>
        <h1 className="font-serif text-3xl font-semibold">Chat</h1>
      </header>

      <div className="px-5 pt-5">
        <DashboardSearchField label="Search conversations" />
      </div>

      <section
        aria-label="Conversations"
        className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center"
      >
        <span className="grid size-14 place-items-center rounded-full bg-surface text-plum shadow-card">
          <MessageCircle className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-4 font-serif text-xl font-semibold text-ink">No messages yet</p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-soft">
          Your conversations will appear here once you start chatting.
        </p>
      </section>
    </>
  )
}
