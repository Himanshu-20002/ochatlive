import type { LucideIcon } from 'lucide-react'
import {
  Bell,
  Compass,
  Gamepad2,
  Gift,
  Heart,
  House,
  ImageIcon,
  Mic,
  MessageCircle,
  Paperclip,
  PhoneOff,
  Search,
  Send,
  Share2,
  Sparkles,
  UserPlus,
  UserRound,
  Video,
  Volume2,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { Avatar } from './avatar'

type ScreenShellProps = {
  children: ReactNode
  className?: string
}

function ScreenShell({ children, className }: ScreenShellProps) {
  return <div className={cn('flex h-full flex-col pt-10 text-ink', className)}>{children}</div>
}

const bottomNavItems: { icon: LucideIcon; label: string }[] = [
  { icon: House, label: 'Home' },
  { icon: Compass, label: 'Discover' },
  { icon: Mic, label: 'Live' },
  { icon: Heart, label: 'Date' },
  { icon: UserRound, label: 'Profile' },
]

function BottomNav({ activeIndex }: { activeIndex: number }) {
  return (
    <div className="mt-auto flex items-center justify-around rounded-t-[1.4rem] bg-surface px-3 pt-3 pb-5 shadow-card">
      {bottomNavItems.map((item, index) => {
        const Icon = item.icon
        const isActive = index === activeIndex

        return (
          <span
            key={item.label}
            className={cn(
              'grid place-items-center gap-0.5 text-[8px]',
              isActive ? 'font-semibold text-plum-text' : 'text-ink-soft',
            )}
          >
            <span className={cn('grid size-7 place-items-center rounded-full', isActive && 'bg-lavender-light/60')}>
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            {item.label}
          </span>
        )
      })}
    </div>
  )
}

export function HomeScreen() {
  const stories = [
    { initial: 'A', tone: 'plum' as const },
    { initial: 'J', tone: 'lavender' as const },
    { initial: 'M', tone: 'blush' as const },
    { initial: 'L', tone: 'gold' as const },
  ]

  return (
    <ScreenShell className="bg-canvas">
      <div className="flex items-center justify-between px-4">
        <div>
          <p className="text-[8px] tracking-[0.2em] text-plum-text uppercase">Discover</p>
          <p className="font-serif text-base font-semibold">Good evening</p>
        </div>
        <span className="relative grid size-8 place-items-center rounded-full bg-surface shadow-card">
          <Bell className="size-3.5 text-plum" aria-hidden="true" />
          <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-gold" />
        </span>
      </div>

      <div className="mx-4 mt-3 flex items-center gap-2 rounded-full bg-surface px-3 py-2 text-[9px] text-ink-soft shadow-card">
        <Search className="size-3" aria-hidden="true" />
        Search people and rooms
      </div>

      <div className="mt-4 flex gap-3 px-4">
        {stories.map((story) => (
          <span key={story.initial} className="rounded-full bg-brand-royal p-[2px]">
            <Avatar initial={story.initial} tone={story.tone} size="md" className="ring-2 ring-surface" />
          </span>
        ))}
      </div>

      <div className="mx-4 mt-4 rounded-[1.1rem] bg-surface p-3 shadow-card">
        <div className="flex items-center gap-3">
          <Avatar initial="A" tone="plum" size="lg" />
          <div className="flex flex-col">
            <p className="text-[11px] font-semibold">Amara</p>
            <p className="text-[9px] text-ink-soft">Music lover and coffee dates</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <span className="rounded-full bg-lavender-light/50 px-2 py-1 text-[8px] text-plum-text">Live music</span>
          <span className="rounded-full bg-blush/50 px-2 py-1 text-[8px] text-plum-text">Board games</span>
        </div>
        <div className="mt-3 flex gap-2 text-[9px] font-semibold">
          <span className="flex-1 rounded-full bg-lavender py-1.5 text-center text-surface">Say hi</span>
          <span className="flex-1 rounded-full border border-line py-1.5 text-center text-ink-soft">Later</span>
        </div>
      </div>

      <div className="mx-4 mt-3 rounded-[1.1rem] bg-surface p-3 shadow-card">
        <div className="flex items-center gap-2">
          <Avatar initial="S" tone="blush" size="sm" />
          <div className="flex flex-col">
            <p className="text-[10px] font-semibold">Sofia</p>
            <p className="text-[8px] text-ink-soft">Shared a moment</p>
          </div>
        </div>
        <div className="mt-2 flex h-16 items-center justify-center rounded-xl bg-brand-romantic">
          <Sparkles className="size-5 text-plum-text" aria-hidden="true" />
        </div>
        <div className="mt-2 flex items-center gap-4 text-ink-soft">
          <Heart className="size-3.5 fill-soft-pink text-soft-pink" aria-hidden="true" />
          <MessageCircle className="size-3.5" aria-hidden="true" />
          <Share2 className="size-3.5" aria-hidden="true" />
        </div>
      </div>

      <BottomNav activeIndex={0} />
    </ScreenShell>
  )
}

export function DiscoverFeedScreen() {
  const chips = ['For you', 'Trending', 'New']

  return (
    <ScreenShell className="bg-canvas">
      <div className="flex items-center justify-between px-5">
        <p className="font-serif text-xl font-semibold">Discover</p>
        <span className="grid size-8 place-items-center rounded-full bg-surface shadow-card">
          <Search className="size-3.5 text-plum" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 flex gap-2 px-5 text-[9px]">
        {chips.map((chip, index) => (
          <span
            key={chip}
            className={cn(
              'rounded-full px-3 py-1',
              index === 0 ? 'bg-primary text-primary-foreground' : 'bg-surface text-ink-soft shadow-card',
            )}
          >
            {chip}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3 px-4">
        <article className="rounded-2xl bg-surface p-3 shadow-card">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Avatar initial="S" tone="blush" size="md" />
              <span aria-hidden="true" className="absolute right-0 bottom-0 size-2.5 rounded-full bg-primary ring-2 ring-surface" />
            </div>
            <div className="flex flex-col">
              <p className="text-[10px] font-semibold">Sofia</p>
              <p className="text-[8px] text-ink-soft">Shared a moment</p>
            </div>
          </div>
          <div className="mt-3 flex h-24 items-center justify-center rounded-xl bg-brand-romantic">
            <Sparkles className="size-6 text-plum-text" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-center gap-4 text-ink-soft">
            <Heart className="size-3.5 fill-soft-pink text-soft-pink" aria-hidden="true" />
            <MessageCircle className="size-3.5" aria-hidden="true" />
            <Share2 className="size-3.5" aria-hidden="true" />
          </div>
        </article>

        <article className="rounded-2xl bg-surface p-3 shadow-card">
          <div className="flex items-center gap-3">
            <Avatar initial="J" tone="lavender" size="md" />
            <div className="flex flex-1 flex-col">
              <p className="text-[10px] font-semibold">Jonah</p>
              <p className="text-[8px] text-ink-soft">Live music and board games</p>
            </div>
          </div>
          <div className="mt-3 flex gap-2 text-[9px] font-semibold">
            <span className="flex-1 rounded-full bg-lavender py-1.5 text-center text-surface">Connect</span>
            <span className="flex-1 rounded-full border border-line py-1.5 text-center text-ink-soft">Not now</span>
          </div>
        </article>
      </div>

      <BottomNav activeIndex={1} />
    </ScreenShell>
  )
}

export function LiveRoomScreen() {
  return (
    <ScreenShell className="bg-night-room text-surface">
      <div className="flex items-center justify-between px-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-pink px-2 py-0.5 text-[8px] font-bold tracking-widest text-night uppercase">
          <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-night" />
          Live
        </span>
        <span className="text-[8px] text-surface/80">Live audience</span>
      </div>

      <div className="mt-6 flex flex-col items-center gap-3 px-4">
        <p className="text-[8px] tracking-[0.2em] text-blush uppercase">Host seats</p>
        <div className="flex items-end gap-5">
          <Avatar initial="R" tone="blush" size="xl" className="ring-2 ring-gold" />
          <Avatar initial="Q" tone="blush" size="xl" className="ring-2 ring-gold" />
        </div>
        <p className="text-[8px] tracking-[0.2em] text-surface/70 uppercase">Guest speakers</p>
        <div className="flex gap-2">
          {['K', 'E', 'T', 'N'].map((initial) => (
            <span
              key={initial}
              className="grid size-7 place-items-center rounded-full border border-gold/60 bg-surface/10 text-[9px] font-semibold"
            >
              {initial}
            </span>
          ))}
        </div>
      </div>

      <div className="mx-4 mt-5 flex flex-col gap-1.5 text-[9px]">
        <p className="max-w-[85%] rounded-2xl bg-surface/15 px-2.5 py-1.5 backdrop-blur-sm">
          <span className="font-semibold text-blush">Kai </span>
          Welcome to the room
        </p>
        <p className="ml-auto max-w-[85%] rounded-2xl bg-surface/15 px-2.5 py-1.5 backdrop-blur-sm">
          <span className="font-semibold text-blush">Noor </span>
          Pull up a seat
        </p>
      </div>

      <div className="mx-3 mt-auto mb-5 flex items-center justify-between rounded-full bg-surface/15 px-4 py-2.5 backdrop-blur-sm">
        <Mic className="size-3.5" aria-hidden="true" />
        <Heart className="size-3.5 fill-soft-pink text-soft-pink" aria-hidden="true" />
        <span className="grid size-7 place-items-center rounded-full bg-gold">
          <Gift className="size-3.5 text-night" aria-hidden="true" />
        </span>
      </div>
    </ScreenShell>
  )
}

export function BlindDateScreen() {
  return (
    <ScreenShell className="bg-brand-romantic">
      <p className="text-center text-[8px] tracking-[0.25em] text-plum-text uppercase">Blind Date</p>

      <div className="mt-8 flex flex-col items-center gap-4 px-4">
        <div className="flex items-center gap-3">
          <Avatar initial="A" tone="plum" size="lg" className="ring-4 ring-surface/70" />
          <Heart className="size-4 fill-plum-text text-plum-text" aria-hidden="true" />
          <Avatar initial="J" tone="lavender" size="lg" className="ring-4 ring-surface/70" />
        </div>
        <p className="text-center font-serif text-xl leading-tight">{"Say hello when you're ready"}</p>
        <p className="text-center text-[9px] text-plum-text">Reveal only when you&apos;re both comfortable.</p>
      </div>

      <div className="mx-4 mt-auto mb-6 rounded-full bg-plum py-2.5 text-center text-[10px] font-semibold text-surface">
        Start a conversation
      </div>
    </ScreenShell>
  )
}

export function ChatScreen() {
  return (
    <ScreenShell className="bg-canvas">
      <div className="flex items-center gap-2 border-b border-line px-4 pb-2">
        <Avatar initial="S" tone="blush" size="sm" />
        <div className="flex flex-col">
          <p className="text-[10px] font-semibold">Sofia</p>
          <p className="text-[8px] text-ink-soft">Active now</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3 py-3 text-[9px]">
        <p className="max-w-[75%] self-start rounded-2xl rounded-bl-md bg-surface px-3 py-2 shadow-card">
          Hi! Loved your last live room.
        </p>
        <p className="max-w-[75%] self-end rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground">
          Thank you! Want to join the next one?
        </p>
        <p className="max-w-[75%] self-start rounded-2xl rounded-bl-md bg-surface px-3 py-2 shadow-card">
          {"Yes, let's do it."}
        </p>
        <div className="flex h-16 w-28 items-center justify-center self-end rounded-xl bg-brand-romantic">
          <ImageIcon className="size-4 text-plum-text" aria-hidden="true" />
        </div>
      </div>

      <div className="mx-3 mb-5 flex items-center gap-2 rounded-full bg-surface px-3 py-2 shadow-card">
        <Paperclip className="size-3 text-plum" aria-hidden="true" />
        <span className="flex-1 text-[9px] text-ink-soft">Write a message</span>
        <span className="grid size-6 place-items-center rounded-full bg-primary">
          <Send className="size-3 text-primary-foreground" aria-hidden="true" />
        </span>
      </div>
    </ScreenShell>
  )
}

export function CallScreen() {
  return (
    <ScreenShell className="bg-brand-primary text-surface">
      <p className="text-center text-[8px] tracking-[0.2em] uppercase">Video call</p>
      <p className="text-center font-serif text-lg">Sofia</p>
      <p className="text-center text-[9px] text-surface/85">Connected</p>

      <div className="mt-6 flex justify-center">
        <Avatar initial="S" tone="blush" size="xl" className="size-24 text-2xl ring-4 ring-gold/70" />
      </div>

      <div className="mt-auto flex justify-end px-4">
        <span className="h-20 w-14 rounded-xl bg-surface/25 ring-1 ring-surface/40" />
      </div>

      <div className="mx-3 mt-4 mb-5 flex items-center justify-center gap-3 rounded-full bg-surface/20 px-3 py-2.5 backdrop-blur-sm">
        <span className="grid size-8 place-items-center rounded-full bg-surface/25">
          <Mic className="size-3.5" aria-hidden="true" />
        </span>
        <span className="grid size-8 place-items-center rounded-full bg-surface/25">
          <Video className="size-3.5" aria-hidden="true" />
        </span>
        <span className="grid size-8 place-items-center rounded-full bg-surface/25">
          <Volume2 className="size-3.5" aria-hidden="true" />
        </span>
        <span className="grid size-9 place-items-center rounded-full bg-dusty-rose text-ink">
          <PhoneOff className="size-3.5" aria-hidden="true" />
        </span>
      </div>
    </ScreenShell>
  )
}

export function GameLobbyScreen() {
  const players = [
    { initial: 'A', name: 'Amara', tone: 'plum' as const },
    { initial: 'J', name: 'Jonah', tone: 'lavender' as const },
    { initial: 'S', name: 'Sofia', tone: 'blush' as const },
  ]

  return (
    <ScreenShell className="bg-lavender-light">
      <p className="text-center text-[8px] tracking-[0.2em] text-plum-text uppercase">Game lobby</p>
      <p className="text-center font-serif text-lg">Bring your friends</p>

      <div className="mx-4 mt-4 grid grid-cols-2 gap-2">
        {players.map((player) => (
          <div key={player.name} className="flex items-center gap-2 rounded-xl bg-surface/85 p-2">
            <Avatar initial={player.initial} tone={player.tone} size="sm" />
            <div className="flex flex-col">
              <p className="text-[9px] font-semibold">{player.name}</p>
              <p className="rounded-full bg-cream px-1.5 text-[7px] text-plum-text">Ready</p>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-center gap-1 rounded-xl border border-dashed border-plum/60 p-2 text-[9px] text-plum-text">
          <UserPlus className="size-3" aria-hidden="true" />
          Invite
        </div>
      </div>

      <div className="mx-4 mt-4 rounded-2xl bg-surface p-4 text-center shadow-card">
        <Gamepad2 className="mx-auto size-6 text-plum" aria-hidden="true" />
        <p className="mt-2 font-serif text-sm">Waiting for everyone</p>
        <p className="mt-1 text-[8px] text-ink-soft">Start together once the lobby is ready.</p>
      </div>

      <div className="mx-4 mt-3 rounded-full bg-primary py-2.5 text-center text-[10px] font-semibold text-primary-foreground">
        Invite friends
      </div>
    </ScreenShell>
  )
}
