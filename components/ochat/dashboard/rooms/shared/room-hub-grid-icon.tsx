export const QUICK_CHAT_CHIPS = ['👋 Hi!', '🔥 Vibe', '👑 Royal', '👏 Clap'] as const

export function RoomHubGridIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" stroke="#FEF3C7" strokeWidth="1.9" />
      <circle cx="17.25" cy="6.75" r="3.6" stroke="#F59E0B" strokeWidth="2.1" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" stroke="#FEF3C7" strokeWidth="1.9" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" stroke="#FEF3C7" strokeWidth="1.9" />
    </svg>
  )
}
