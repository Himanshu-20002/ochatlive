'use client'

import { motion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Share2,
  User,
} from 'lucide-react'
import Link from 'next/link'
import { memo, useState } from 'react'

import { OfficialTag } from '@/components/ochat/official-tag'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { cn } from '@/lib/utils'
import { useUserProfileSheet } from '../user-profile-sheet'
import { getMomentAspectStyle, MomentMediaImage, MomentMediaVideo } from './moment-media'
import { type MomentPost, useMomentActions } from './moments-provider'

export function formatMomentTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime())
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

type MomentCardProps = {
  moment: MomentPost
  isDetail?: boolean
}

export const MomentCard = memo(function MomentCard({ moment, isDetail = false }: MomentCardProps) {
  const { openUserProfile } = useUserProfileSheet()
  const { toggleLikeMoment, openComments, openShare, openSafety } = useMomentActions()
  const [mediaIndex, setMediaIndex] = useState(0)

  const mediaCount = moment.media.length
  const safeIndex = Math.min(mediaIndex, Math.max(0, mediaCount - 1))
  const currentMedia = moment.media[safeIndex]

  const mediaContainerStyle = currentMedia
    ? getMomentAspectStyle(moment.mediaOrientation, currentMedia.width, currentMedia.height)
    : undefined

  return (
    <article
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 420px' }}
      className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
    >
      {/* Author Header */}
      <div className="flex items-center justify-between gap-2.5 px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() =>
            openUserProfile(moment.authorId, {
              name: moment.authorName,
              avatarUrl: moment.authorAvatar ?? undefined,
            })
          }
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-gradient-to-br from-lavender/20 to-blush/30">
            {moment.authorAvatar ? (
              <img
                src={moment.authorAvatar}
                alt={moment.authorName}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="size-5 text-plum-text/75" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-bold text-ink">{moment.authorName}</span>
              {moment.isVerified && <VerifiedTick className="size-4 shrink-0" />}
              <OfficialTag tier={moment.officialTier} className="h-5 scale-90" />
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-soft">
              {moment.authorUsername && (
                <span className="truncate">@{moment.authorUsername}</span>
              )}
              <span aria-hidden="true">·</span>
              <span>{formatMomentTime(moment.createdAt)}</span>
              {moment.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 truncate">
                    <MapPin className="size-2.5 shrink-0 text-plum-text" aria-hidden="true" />
                    {moment.location}
                  </span>
                </>
              )}
              <span
                title={moment.visibility === 'PUBLIC' ? 'Public' : 'Followers only'}
                className="inline-flex items-center gap-0.5 text-[10px] text-ink-soft"
              >
                {moment.visibility === 'FOLLOWERS' ? (
                  <Lock className="size-2.5" aria-hidden="true" />
                ) : (
                  <Globe className="size-2.5" aria-hidden="true" />
                )}
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openSafety(moment)}
          aria-label={`More options for ${moment.authorName}'s moment`}
          className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Media Carousel */}
      {currentMedia && (
        <div className="relative mx-3 overflow-hidden rounded-2xl border border-line bg-night-deep/95">
          {currentMedia.kind === 'VIDEO' ? (
            <div
              style={mediaContainerStyle}
              className={cn(
                'w-full',
                isDetail ? 'max-h-[460px]' : 'max-h-[420px]',
              )}
            >
              <MomentMediaVideo
                key={currentMedia.mediaId || currentMedia.url}
                src={currentMedia.url}
                poster={currentMedia.thumbnailUrl}
                fit="contain"
              />
            </div>
          ) : isDetail ? (
            <div style={mediaContainerStyle} className="max-h-[480px] w-full">
              <MomentMediaImage
                src={currentMedia.url}
                alt={moment.caption || 'Moment photo'}
                fit="contain"
              />
            </div>
          ) : (
            <Link
              href={`/dashboard/moments/${moment.id}`}
              style={mediaContainerStyle}
              className="block max-h-[420px] w-full"
            >
              <MomentMediaImage
                src={currentMedia.url}
                alt={moment.caption || 'Moment photo'}
                fit="contain"
              />
            </Link>
          )}

          {/* Multi-media indicator & arrows */}
          {mediaCount > 1 && (
            <>
              <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-night-deep/75 px-2.5 py-0.5 text-[10px] font-bold text-white tabular-nums backdrop-blur-xs">
                {safeIndex + 1}/{mediaCount}
              </span>
              {safeIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setMediaIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous media"
                  className="absolute top-1/2 left-2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-night-deep/65 text-white transition active:scale-90"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              )}
              {safeIndex < mediaCount - 1 && (
                <button
                  type="button"
                  onClick={() => setMediaIndex((i) => Math.min(mediaCount - 1, i + 1))}
                  aria-label="Next media"
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-night-deep/65 text-white transition active:scale-90"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              )}
              <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
                {moment.media.map((item, idx) => (
                  <button
                    key={item.mediaId || `${item.url}-${idx}`}
                    type="button"
                    onClick={() => setMediaIndex(idx)}
                    aria-label={`View media ${idx + 1}`}
                    className={cn(
                      'h-1.5 rounded-full transition-all',
                      idx === safeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/50',
                    )}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Caption & Hashtags */}
      <div className="px-4 pt-3 pb-1">
        {moment.caption && (
          <p className="text-sm leading-relaxed text-ink">{moment.caption}</p>
        )}
        {moment.hashtags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {moment.hashtags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-lavender-light/30 px-2.5 py-0.5 text-[11px] font-bold text-plum-text"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between px-4 pt-2 pb-3.5 text-xs font-semibold text-ink-soft">
        <div className="flex items-center gap-4">
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => toggleLikeMoment(moment.id)}
            aria-pressed={moment.isLiked}
            aria-label={moment.isLiked ? 'Unlike moment' : 'Like moment'}
            className={cn(
              'inline-flex items-center gap-1.5 transition-colors',
              moment.isLiked ? 'font-bold text-rose-500' : 'hover:text-ink',
            )}
          >
            <Heart
              className={cn('size-4.5', moment.isLiked && 'fill-rose-500 text-rose-500')}
              aria-hidden="true"
            />
            <span className="tabular-nums">{moment.likesCount}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => openComments(moment.id)}
            aria-label="Open comments"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
          >
            <MessageCircle className="size-4.5" aria-hidden="true" />
            <span className="tabular-nums">{moment.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => openShare(moment)}
            aria-label="Share moment"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
          >
            <Share2 className="size-4" aria-hidden="true" />
            <span className="tabular-nums">{moment.sharesCount}</span>
          </button>
        </div>

        {!isDetail && (
          <Link
            href={`/dashboard/moments/${moment.id}`}
            className="text-[11px] font-bold text-plum-text hover:underline"
          >
            View post
          </Link>
        )}
      </div>
    </article>
  )
})
