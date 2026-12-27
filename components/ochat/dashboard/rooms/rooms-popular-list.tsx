import { Clock, Crown, Heart, Lock, Play, Zap } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import type { PopularRoomItem } from '@/Data/rooms-dummy-data'
import { fetchRoomNextEvents, type NextRoomEventSummary } from '@/lib/rooms-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'
import { LiveAvatarStack } from '../shared/live-avatar-stack'
import { RoomEventTopBadge } from './shared/room-event-top-badge'

const experienceFilters = [
  { id: 'blind-date', label: 'Blind date', icon: Heart },
  { id: 'truth-dare', label: 'Truth & Dare', icon: Zap },
  { id: 'voice', label: 'Voice chat', icon: Zap },
] as const

type RoomsPopularListProps = {
  rooms: PopularRoomItem[]
  activeFilter: string | null
  kickedSecondsByRoom?: Record<string, number>
  onFilterToggle: (filterId: string) => void
}

export function RoomsPopularList({
  rooms,
  activeFilter,
  kickedSecondsByRoom = {},
  onFilterToggle,
}: RoomsPopularListProps) {
  const { livePresence } = useDashboardSession()
  const activeCount = Math.max(1, livePresence.activeNowCount)
  const [nextEvents, setNextEvents] = useState<Record<string, NextRoomEventSummary | null>>({})

  useEffect(() => {
    void fetchRoomNextEvents().then(setNextEvents).catch(() => {})
  }, [])

  return (
    <>
      {/* Quick experience filter pills */}
      <div className="relative z-10 mt-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {experienceFilters.map((filter) => {
          const Icon = filter.icon
          const isSelected = activeFilter === filter.id
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => onFilterToggle(filter.id)}
              aria-pressed={isSelected}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold shadow-[0_4px_0_rgba(53,43,66,0.16)] transition-all active:translate-y-0.5 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                isSelected
                  ? 'border-amber-200 bg-ink text-amber-300'
                  : 'border-white/70 bg-surface text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {filter.label}
            </button>
          )
        })}
      </div>

      {/* Popular room list */}
      <section aria-labelledby="popular-room-heading" className="relative z-10 px-4 pt-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="popular-room-heading" className="text-lg font-extrabold tracking-tight text-ink">
              Popular room
            </h2>
            <p className="mt-0.5 text-[11px] font-medium text-ink/75">Jump in, vibe &amp; level up!</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="animate-float-badge inline-flex items-center gap-1 rounded-full border-2 border-amber-200 bg-amber-400 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-ink uppercase shadow-xs">
              ⚡ LIVE LOBBY
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink/85 tabular-nums">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
              {activeCount.toLocaleString()} active now
            </span>
          </div>
        </div>

        <ul className="mt-4 flex flex-col gap-4">
          {rooms.length === 0 ? (
            <li className="rounded-[24px] border-2 border-white/60 bg-surface/85 p-6 text-center text-xs font-bold text-ink-soft shadow-card">
              No rooms match your filter right now.
            </li>
          ) : (
            rooms.map((room, cardIdx) => {
              const kickCooldownSec = kickedSecondsByRoom[room.roomId] ?? 0
              const isUnavailable = room.isAvailable === false || kickCooldownSec > 0
              const liveRoom = livePresence.rooms[room.roomId]
              const realLiveCount = liveRoom?.liveCount ?? 0
              const realAvatars = liveRoom?.avatars ?? []

              const cardContent = (
                <article
                  className={cn(
                    'group relative flex min-h-42 flex-col justify-between overflow-hidden rounded-[24px] border-2 p-4 text-surface transition-transform duration-200',
                    isUnavailable
                      ? 'cursor-not-allowed border-white/25 opacity-90 shadow-[0_6px_0_rgba(33,26,54,0.22),0_10px_18px_rgba(33,26,54,0.14)]'
                      : 'border-white/45 shadow-[0_6px_0_rgba(33,26,54,0.34),0_14px_24px_rgba(33,26,54,0.2)] hover:-translate-y-0.5 active:translate-y-1 active:shadow-[0_2px_0_rgba(33,26,54,0.35)]',
                    room.backdropGradient,
                  )}
                >
                  {room.backdropImage && (
                    <>
                      <Image
                        src={room.backdropImage}
                        alt=""
                        fill
                        loading="eager"
                        decoding="sync"
                        sizes="(max-width: 767px) 100vw, 420px"
                        className={cn(
                          'object-cover object-center transition-transform duration-500',
                          isUnavailable ? 'grayscale-[45%] brightness-65' : 'group-hover:scale-105',
                        )}
                      />
                      {!room.rawBackdrop && (
                        <div aria-hidden="true" className={cn('absolute inset-0 opacity-72', room.backdropGradient)} />
                      )}
                    </>
                  )}
                  <div
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-0',
                      isUnavailable
                        ? 'bg-night-deep/55'
                        : room.rawBackdrop
                          ? 'bg-linear-to-r from-night-deep/65 via-night-deep/15 to-transparent'
                          : 'bg-linear-to-t from-night-deep/85 via-night-deep/25 to-transparent',
                    )}
                  />

                  {/* Animated collectible holo-shimmer sweep (live rooms only) */}
                  {!isUnavailable && (
                    <div
                      aria-hidden="true"
                      style={{ animationDelay: `${cardIdx * 1.1}s` }}
                      className="animate-card-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-linear-to-r from-transparent via-white/25 to-transparent"
                    />
                  )}

                  {/* Top arcade chips: Level + ID on left, LIVE or Not Available pill on right */}
                  <div className="relative z-10 space-y-1.5">
                    {nextEvents[room.roomId] && (
                      <RoomEventTopBadge event={nextEvents[room.roomId]!} />
                    )}
                    <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wide shadow-xs',
                          isUnavailable
                            ? 'border-white/25 bg-white/15 text-surface/85'
                            : 'border-amber-200/70 bg-amber-400 text-ink',
                        )}
                      >
                        {room.level}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-white/30 bg-night-deep/45 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-surface backdrop-blur-md">
                        ID {room.roomId}
                      </span>
                    </div>

                    {isUnavailable ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-night-deep/75 px-2.5 py-0.5 text-[10px] font-extrabold text-white/85 tabular-nums backdrop-blur-md">
                        {kickCooldownSec > 0 ? (
                          <>
                            <Clock className="size-2.5 text-amber-300" aria-hidden="true" />
                            Cooldown {kickCooldownSec}s
                          </>
                        ) : (
                          <>
                            <Lock className="size-2.5 text-amber-300" aria-hidden="true" />
                            Not Available
                          </>
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/50 bg-night-deep/75 px-2.5 py-0.5 text-[10px] font-black text-surface tabular-nums backdrop-blur-md">
                        {/* Animated 3-bar live audio equalizer */}
                        <span aria-hidden="true" className="flex h-2.5 items-end gap-[2px]">
                          <span
                            style={{ animationDelay: '0ms' }}
                            className="animate-eq-bar h-full w-[2.5px] rounded-full bg-emerald-400"
                          />
                          <span
                            style={{ animationDelay: '180ms' }}
                            className="animate-eq-bar h-full w-[2.5px] rounded-full bg-amber-300"
                          />
                          <span
                            style={{ animationDelay: '340ms' }}
                            className="animate-eq-bar h-full w-[2.5px] rounded-full bg-rose-400"
                          />
                        </span>
                        {realLiveCount}
                      </span>
                    )}
                  </div>

                  {/* Middle hero: Playful vibe emoji + bold title + crowned host */}
                  <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1.5 text-lg font-black leading-tight tracking-tight text-surface drop-shadow-sm">
                        <span
                          aria-hidden="true"
                          className={cn('inline-block text-xl', !isUnavailable && 'animate-float-badge')}
                        >
                          {room.vibeEmoji}
                        </span>
                        <span className="truncate">{room.roomTitle}</span>
                      </h3>

                      {room.isOfficial ? (
                        <p className="mt-1.5 text-xs font-medium text-surface/80">{room.meta}</p>
                      ) : (
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="relative shrink-0">
                            <span className="relative block size-7 overflow-hidden rounded-full ring-2 ring-amber-300">
                              <Image
                                src={room.hostAvatar}
                                alt={room.hostName}
                                fill
                                sizes="28px"
                                className="object-cover"
                              />
                            </span>
                            <Crown
                              aria-hidden="true"
                              className="absolute -top-2 -right-1 size-3.5 rotate-12 fill-amber-300 text-amber-500 drop-shadow-xs"
                            />
                          </span>
                          <p className="truncate text-xs font-semibold text-surface/90">
                            {room.hostName}
                            <span className="mx-1.5 opacity-60">·</span>
                            <span className="font-medium text-surface/75">{room.meta}</span>
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                  </div>

                  {/* Bottom bar: vibrant listener stack + 3D arcade JOIN or disabled Coming Soon */}
                  <div className="relative z-10 mt-4 flex items-center justify-between gap-2">
                    {isUnavailable ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white/80 backdrop-blur-xs">
                        In Development
                      </span>
                    ) : (
                      <LiveAvatarStack
                        avatars={realAvatars}
                        totalCount={realLiveCount}
                        emptyLabel="Open · Join now"
                      />
                    )}

                    {isUnavailable ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-[11px] font-extrabold tracking-wide text-white/85 uppercase backdrop-blur-md">
                        <Lock className="size-3" aria-hidden="true" />
                        Coming Soon
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-amber-100 bg-linear-to-b from-amber-300 via-amber-400 to-orange-400 px-4 py-1.5 text-xs font-black tracking-wide text-ink uppercase shadow-[0_4px_0_#b45309] transition-all group-hover:brightness-105 group-active:translate-y-0.5 group-active:shadow-[0_1px_0_#b45309]">
                        <Play className="size-3.5 fill-ink" aria-hidden="true" />
                        Join
                      </span>
                    )}
                  </div>
                </article>
              )

              return (
                <li key={room.id}>
                  {isUnavailable ? (
                    <div aria-disabled="true" className="block rounded-[24px]">
                      {cardContent}
                    </div>
                  ) : room.href ? (
                    <Link
                      href={room.href}
                      aria-label={`Join ${room.roomTitle}`}
                      className="block rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {cardContent}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Join ${room.roomTitle}`}
                      className="block w-full rounded-[24px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {cardContent}
                    </button>
                  )}
                </li>
              )
            })
          )}
        </ul>
      </section>
    </>
  )
}
