'use client'

import { ChevronDown, ChevronUp, Heart, Pin, Send, Sparkles } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'

import { Avatar } from '@/components/ochat/avatar'
import {
  floatingUsers,
  globalChatSnippets,
  risingHearts,
  type GlobalChatSnippet,
  type SuperChatItem,
} from '@/Data/home-dummy-data'
import { cn } from '@/lib/utils'
import { HomeSuperChatDock } from './home-super-chat-dock'

export function HomeLiveStage() {
  const [isChatCollapsed, setIsChatCollapsed] = useState(false)
  const [pinnedSuperChat, setPinnedSuperChat] = useState<SuperChatItem | null>(null)
  const [messages, setMessages] = useState<GlobalChatSnippet[]>(globalChatSnippets)
  const [chatInput, setChatInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const handleSuperChatTrigger = useCallback((item: SuperChatItem) => {
    setPinnedSuperChat(item)
  }, [])

  const handleSendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = chatInput.trim()
    if (!trimmed) return

    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        location: 'MALIBU',
        distance: '0 KMS AWAY',
        author: 'You',
        initial: 'A',
        tone: 'plum',
        text: trimmed,
      },
    ])
    setChatInput('')
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (!pinnedSuperChat) return
    const timeout = window.setTimeout(() => {
      setPinnedSuperChat(null)
    }, 4000)
    return () => window.clearTimeout(timeout)
  }, [pinnedSuperChat])

  return (
    <section aria-label="Live activity stage" className="bg-home-stage relative overflow-hidden px-4 pt-4 pb-28">
      {/* Spacious atmospheric depth background */}
      <Image
        src="/images/live-stage-bg.svg"
        alt=""
        fill
        priority
        aria-hidden="true"
        className="pointer-events-none object-cover object-center"
      />

      {/* Full-stage rising dummy users & hearts: fade in smoothly behind the search bar and exit out the top */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bottom-24 overflow-hidden [mask-image:linear-gradient(to_bottom,black_0%,black_78%,transparent_100%)]"
      >
        {floatingUsers.map((user) => (
          <div
            key={user.id}
            style={
              {
                left: user.left,
                bottom: '0px',
                '--float-duration': user.duration,
                '--float-delay': user.delay,
              } as CSSProperties
            }
            className="animate-float-up absolute flex flex-col items-center"
          >
            <span className="rounded-full bg-surface p-0.5 shadow-card">
              <Avatar initial={user.initial} tone={user.tone} size={user.size} />
            </span>
          </div>
        ))}

        {risingHearts.map((heart) => (
          <Heart
            key={heart.id}
            style={
              {
                right: heart.right,
                bottom: heart.bottom,
                '--heart-duration': heart.duration,
                '--heart-delay': heart.delay,
              } as CSSProperties
            }
            className={cn('animate-heart-rise absolute fill-rose-500/85 text-rose-500/85 drop-shadow-sm', heart.size)}
          />
        ))}
      </div>

      {/* Aligned 2-row header + 30s pinned Super Chats */}
      <HomeSuperChatDock onSuperChatTrigger={handleSuperChatTrigger} />

      {/* Stage spacer with Global chat card anchored on the left side */}
      <div className="relative z-20 mt-4 flex min-h-48 items-end justify-start">
        <div
          aria-label="Global chat"
          className="flex w-[64%] max-w-[248px] flex-col rounded-none border border-white/35 bg-white/18 shadow-[0_4px_14px_rgba(53,43,66,0.08)] backdrop-blur-xl transition-all duration-300"
        >
          <button
            type="button"
            onClick={() => setIsChatCollapsed((prev) => !prev)}
            aria-expanded={!isChatCollapsed}
            className={cn(
              'flex w-full items-center justify-between bg-white/30 px-3 py-2 text-left backdrop-blur-md transition-colors hover:bg-white/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
              !isChatCollapsed && 'border-b border-white/25',
            )}
          >
            <span className="flex items-center gap-2 text-xs font-bold tracking-tight text-ink">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
              Global chat.
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink/75">
              {isChatCollapsed ? (
                <>
                  Expand
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Collapse
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              )}
            </span>
          </button>

          {!isChatCollapsed && (
            <div className="flex h-44 flex-col">
              {pinnedSuperChat && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex shrink-0 flex-col gap-1 border-b border-white/40 bg-linear-to-r from-amber-400/35 via-rose-400/25 to-white/25 px-3 py-2 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[9px] font-extrabold tracking-wider text-ink uppercase">
                      <Pin className="size-2.5 text-rose-600" aria-hidden="true" />
                      Super Chat
                    </span>
                    <Sparkles className="size-3 text-amber-600" aria-hidden="true" />
                  </div>
                  <div className="flex items-start gap-1.5 text-[11px] leading-snug">
                    <Avatar
                      initial={pinnedSuperChat.initial}
                      tone={pinnedSuperChat.tone}
                      size="sm"
                      className="mt-0.5 size-4 text-[8px] ring-1 ring-amber-400"
                    />
                    <p className="min-w-0 flex-1 text-ink">
                      <span className="font-bold">{pinnedSuperChat.name}</span>{' '}
                      <span className="text-ink/85">{pinnedSuperChat.message}</span>
                    </p>
                  </div>
                </div>
              )}

              <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {messages.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 text-[11px] leading-snug">
                    <Avatar
                      initial={item.initial}
                      tone={item.tone}
                      size="sm"
                      className="mt-0.5 size-4 text-[8px] ring-1 ring-white/50"
                    />
                    <p className="min-w-0 flex-1 text-ink">
                      <span className="font-bold">{item.author}</span>{' '}
                      <span className="text-ink/80">{item.text}</span>
                    </p>
                  </li>
                ))}
                <div ref={messagesEndRef} aria-hidden="true" />
              </ul>

              <form
                onSubmit={handleSendMessage}
                className="flex shrink-0 items-center gap-1.5 border-t border-white/25 bg-white/20 px-2.5 py-1.5 backdrop-blur-md"
              >
                <label htmlFor="global-chat-input" className="sr-only">
                  Send a message to Global chat
                </label>
                <input
                  id="global-chat-input"
                  type="text"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Say something..."
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-ink outline-none placeholder:text-ink/55"
                />
                <button
                  type="submit"
                  aria-label="Send global chat message"
                  disabled={!chatInput.trim()}
                  className="grid size-6 shrink-0 place-items-center bg-plum text-surface transition-opacity disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Send className="size-3" aria-hidden="true" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
