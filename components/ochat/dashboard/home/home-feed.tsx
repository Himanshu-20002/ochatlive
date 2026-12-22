'use client'

import { Flame, Heart, MessageCircle, MoreHorizontal } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'

import { Avatar } from '@/components/ochat/avatar'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { feedPosts, type FeedPost } from '@/Data/home-dummy-data'
import { cn } from '@/lib/utils'

type HomeFeedProps = {
  searchQuery: string
}

function FeedAuthorHeader({ post, align = 'left' }: { post: FeedPost; align?: 'left' | 'right' }) {
  const isRight = align === 'right'

  return (
    <div className={cn('flex items-center gap-2.5', isRight && 'flex-row-reverse text-right')}>
      <Avatar initial={post.initial} tone={post.tone} size="md" className="size-10 text-sm" />
      <div className="min-w-0 flex-1">
        <div className={cn('flex items-center gap-1', isRight && 'justify-end')}>
          <span className="truncate text-sm font-bold text-ink">{post.author}</span>
          {post.verified && <VerifiedTick className="size-4" />}
        </div>
        <p className="text-[11px] text-ink-soft">{post.meta}</p>
      </div>
      {!isRight && post.kind !== 'live-right' && (
        <button
          type="button"
          aria-label={`More options for ${post.author}'s post`}
          className="grid size-7 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function HomeFeed({ searchQuery }: HomeFeedProps) {
  const [feedTab, setFeedTab] = useState<'for-you' | 'following'>('for-you')
  const [likedIds, setLikedIds] = useState<string[]>([])
  const [pollVotes, setPollVotes] = useState<Record<string, string>>({})

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const visiblePosts = feedPosts.filter((post) => {
    const matchesTab = post.category === feedTab
    if (!normalizedQuery) return matchesTab
    return (
      post.author.toLowerCase().includes(normalizedQuery) ||
      post.meta.toLowerCase().includes(normalizedQuery) ||
      (post.caption?.toLowerCase().includes(normalizedQuery) ?? false) ||
      (post.liveTitle?.toLowerCase().includes(normalizedQuery) ?? false)
    )
  })

  const toggleLike = (id: string) => {
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleVote = (postId: string, optionId: string) => {
    setPollVotes((prev) => ({ ...prev, [postId]: optionId }))
  }

  return (
    <section aria-labelledby="the-feed" className="px-4 pt-6 pb-4">
      <div className="flex items-center justify-between">
        <h2 id="the-feed" className="text-xl font-bold tracking-tight text-ink">
          The feed
        </h2>
        <div role="tablist" aria-label="Feed filter" className="flex items-center gap-3 text-xs font-semibold">
          <button
            type="button"
            role="tab"
            aria-selected={feedTab === 'for-you'}
            onClick={() => setFeedTab('for-you')}
            className={cn(
              'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              feedTab === 'for-you' ? 'text-ink underline decoration-2 underline-offset-4' : 'text-ink-soft',
            )}
          >
            For you
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={feedTab === 'following'}
            onClick={() => setFeedTab('following')}
            className={cn(
              'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              feedTab === 'following' ? 'text-ink underline decoration-2 underline-offset-4' : 'text-ink-soft',
            )}
          >
            Following
          </button>
        </div>
      </div>

      <ul className="mt-4 flex flex-col gap-3.5">
        {visiblePosts.length === 0 ? (
          <li className="rounded-3xl bg-surface p-6 text-center text-sm text-ink-soft shadow-card">
            No feed updates match &ldquo;{searchQuery}&rdquo;.
          </li>
        ) : (
          visiblePosts.map((post) => {
            const isLiked = likedIds.includes(post.id)
            const likeCount = post.likes + (isLiked ? 1 : 0)

            if (post.kind === 'poll' && post.pollOptions) {
              const selectedOptionId = pollVotes[post.id]
              const totalVotes = post.pollOptions.reduce(
                (sum, opt) => sum + opt.votes + (selectedOptionId === opt.id ? 1 : 0),
                0,
              )

              return (
                <li key={post.id} className="rounded-3xl bg-surface p-4 shadow-card">
                  <FeedAuthorHeader post={post} />

                  <p className="mt-3 text-[15px] font-semibold text-ink">{post.caption}</p>

                  <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Poll options">
                    {post.pollOptions.map((option, index) => {
                      const isChosen = selectedOptionId === option.id
                      const optionVotes = option.votes + (isChosen ? 1 : 0)
                      const percentage = totalVotes > 0 ? Math.round((optionVotes / totalVotes) * 100) : 0
                      const isLeading = index === 0 ? percentage >= 50 : percentage > 50

                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleVote(post.id, option.id)}
                          aria-pressed={isChosen}
                          className={cn(
                            'relative flex items-center justify-between overflow-hidden rounded-xl bg-canvas px-3.5 py-2.5 text-left text-xs transition-all active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                            isChosen && 'ring-1.5 ring-plum/50',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            style={{ width: `${percentage}%` }}
                            className={cn(
                              'absolute inset-y-0 left-0 transition-[width] duration-500 ease-out',
                              isChosen || isLeading ? 'bg-cream' : 'bg-line/70',
                            )}
                          />
                          <span className="relative z-10 font-medium text-ink">{option.label}</span>
                          <span className="relative z-10 font-bold text-ink">{percentage}%</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-3.5 flex items-center justify-between text-xs text-ink-soft">
                    <span>{totalVotes} votes</span>
                    <Link
                      href="/dashboard/chat"
                      className="inline-flex items-center gap-1.5 font-medium text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      {post.comments}
                    </Link>
                  </div>
                </li>
              )
            }

            if (post.kind === 'live-right') {
              return (
                <li key={post.id} className="overflow-hidden rounded-3xl bg-surface p-4 shadow-card">
                  <div className="flex items-stretch justify-between gap-3">
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-6">
                      <FeedAuthorHeader post={post} />

                      <div className="flex items-center gap-4 text-xs font-medium text-ink-soft">
                        <button
                          type="button"
                          onClick={() => toggleLike(post.id)}
                          aria-pressed={isLiked}
                          className={cn(
                            'inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                            isLiked ? 'text-rose-500' : 'text-ink-soft hover:text-ink',
                          )}
                        >
                          <Heart className={cn('size-4', isLiked && 'fill-rose-500')} aria-hidden="true" />
                          {likeCount}
                        </button>
                        <Link
                          href="/dashboard/chat"
                          className="inline-flex items-center gap-1.5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <MessageCircle className="size-4" aria-hidden="true" />
                          {post.comments}
                        </Link>
                      </div>
                    </div>

                    <Link
                      href="/dashboard/rooms"
                      aria-label={`Join ${post.author}'s live room`}
                      className="relative w-36 shrink-0 pt-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="absolute top-0 left-1 z-20 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-rose-500 shadow-xs">
                        <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-rose-500" />
                        Live
                      </span>
                      <div className="relative aspect-[4/3] rotate-[3deg] overflow-hidden rounded-2xl bg-night-room shadow-card">
                        <Image
                          src={post.liveImage ?? '/images/live-room.png'}
                          alt={post.liveTitle ?? `${post.author} live stream`}
                          fill
                          sizes="144px"
                          className="object-cover"
                        />
                      </div>
                    </Link>
                  </div>
                </li>
              )
            }

            if (post.kind === 'live-left') {
              return (
                <li key={post.id} className="overflow-hidden rounded-3xl bg-surface p-4 shadow-card">
                  <div className="flex items-stretch justify-between gap-3">
                    <Link
                      href="/dashboard/rooms"
                      aria-label={`Join ${post.author}'s live room`}
                      className="relative w-36 shrink-0 pt-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="absolute top-0 right-1 z-20 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-rose-500 shadow-xs">
                        <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-rose-500" />
                        Live
                      </span>
                      <div className="relative aspect-[4/3] -rotate-[3deg] overflow-hidden rounded-2xl bg-night-room shadow-card">
                        <Image
                          src={post.liveImage ?? '/images/gift-showcase.png'}
                          alt={post.liveTitle ?? `${post.author} live stream`}
                          fill
                          sizes="144px"
                          className="object-cover"
                        />
                      </div>
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-6">
                      <FeedAuthorHeader post={post} align="right" />

                      <div className="flex items-center justify-end gap-4 text-xs font-medium text-ink-soft">
                        <button
                          type="button"
                          onClick={() => toggleLike(post.id)}
                          aria-pressed={isLiked}
                          className={cn(
                            'inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                            isLiked ? 'text-rose-500' : 'text-ink-soft hover:text-ink',
                          )}
                        >
                          {likeCount}
                          <Heart className={cn('size-4', isLiked && 'fill-rose-500')} aria-hidden="true" />
                        </button>
                        <Link
                          href="/dashboard/chat"
                          className="inline-flex items-center gap-1.5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {post.comments}
                          <MessageCircle className="size-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </li>
              )
            }

            // Default text post card
            return (
              <li key={post.id} className="rounded-3xl bg-surface p-4 shadow-card">
                <FeedAuthorHeader post={post} />

                <p className="mt-3 text-[15px] leading-relaxed text-ink">{post.caption}</p>

                <div className="mt-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-4 text-xs font-medium text-ink-soft">
                    <button
                      type="button"
                      onClick={() => toggleLike(post.id)}
                      aria-pressed={isLiked}
                      className={cn(
                        'inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                        isLiked ? 'text-rose-500' : 'text-ink-soft hover:text-ink',
                      )}
                    >
                      <Heart className={cn('size-4', isLiked && 'fill-rose-500')} aria-hidden="true" />
                      {likeCount}
                    </button>
                    <Link
                      href="/dashboard/chat"
                      className="inline-flex items-center gap-1.5 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      {post.comments}
                    </Link>
                  </div>

                  {post.hasFlame && (
                    <span className="grid size-7 place-items-center rounded-full bg-cream/70 text-amber-600">
                      <Flame className="size-4" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </li>
            )
          })
        )}
      </ul>
    </section>
  )
}
