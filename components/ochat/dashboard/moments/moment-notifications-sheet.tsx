'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  AtSign,
  Bell,
  CalendarClock,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import type { NotificationKind, SerializedNotification } from '@/lib/notifications-client'
import { cn } from '@/lib/utils'
import { formatMomentTime } from './moment-card'
import { MomentMediaImage } from './moment-media'
import { useMoments } from './moments-provider'

function getNotificationActionText(kind: NotificationKind): string {
  switch (kind) {
    case 'MOMENT_LIKE':
      return 'liked your Post'
    case 'MOMENT_COMMENT':
      return 'commented on your Post'
    case 'MOMENT_REPLY':
      return 'replied to your comment'
    case 'MOMENT_SHARE':
      return 'shared your Post'
    case 'MOMENT_MENTION':
      return 'mentioned you'
    case 'ROOM_EVENT':
      return 'scheduled a room event'
  }
}

function NotificationKindIcon({ kind }: { kind: NotificationKind }) {
  switch (kind) {
    case 'MOMENT_LIKE':
      return <Heart className="size-3 fill-rose-500 text-rose-500" aria-hidden="true" />
    case 'MOMENT_COMMENT':
    case 'MOMENT_REPLY':
      return <MessageCircle className="size-3 text-lavender" aria-hidden="true" />
    case 'MOMENT_SHARE':
      return <Share2 className="size-3 text-plum-text" aria-hidden="true" />
    case 'MOMENT_MENTION':
      return <AtSign className="size-3 text-emerald-600" aria-hidden="true" />
    case 'ROOM_EVENT':
      return <CalendarClock className="size-3 text-amber-500" aria-hidden="true" />
  }
}

export function MomentNotificationsSheet() {
  const router = useRouter()
  const {
    isNotificationsOpen,
    closeNotifications,
    notifications,
    unreadCount,
    notificationsLoading,
    notificationsLoadingMore,
    notificationsError,
    notificationsHasMore,
    notificationsUnreadOnly,
    setNotificationsUnreadOnly,
    refreshNotifications,
    loadMoreNotifications,
    markOneNotificationRead,
    markAllRead,
    openComments,
  } = useMoments()

  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleNotificationClick = async (item: SerializedNotification) => {
    if (!item.isRead) {
      void markOneNotificationRead(item.id)
    }
    closeNotifications()
    if (item.targetUrl) {
      router.push(item.targetUrl)
    } else if (item.momentId) {
      router.push(`/dashboard/moments/${item.momentId}`)
      if (item.commentId) {
        openComments(item.momentId, item.commentId)
      }
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {isNotificationsOpen && (
        <motion.div
          key="moment-notifications-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-night-deep/60 backdrop-blur-xs sm:items-center"
          onClick={closeNotifications}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lavender sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Bell className="size-4 text-plum-text" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-ink">Notifications</h2>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="inline-flex items-center gap-1 rounded-full bg-lavender-light/30 px-2.5 py-1 text-[11px] font-bold text-plum-text hover:bg-lavender-light/50"
                  >
                    <CheckCheck className="size-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeNotifications}
                  aria-label="Close notifications"
                  className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-2 border-b border-line bg-canvas/60 px-4 py-2">
              <button
                type="button"
                onClick={() => setNotificationsUnreadOnly(false)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-bold transition',
                  !notificationsUnreadOnly
                    ? 'bg-ink text-white'
                    : 'bg-surface text-ink-soft hover:text-ink',
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setNotificationsUnreadOnly(true)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-bold transition',
                  notificationsUnreadOnly
                    ? 'bg-ink text-white'
                    : 'bg-surface text-ink-soft hover:text-ink',
                )}
              >
                Unread
              </button>
            </div>

            {/* List */}
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {notificationsLoading && notifications.length === 0 ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
                </div>
              ) : notificationsError && notifications.length === 0 ? (
                <div className="rounded-2xl border border-line bg-canvas p-6 text-center">
                  <p className="text-xs font-bold text-ink">{notificationsError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshNotifications()}
                    className="mt-2 rounded-full bg-lavender px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Retry
                  </button>
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-12 text-center">
                  <Bell className="mx-auto size-8 text-lavender/50" aria-hidden="true" />
                  <p className="mt-2 text-sm font-bold text-ink">
                    {notificationsUnreadOnly ? 'No unread notifications' : 'No notifications yet'}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    Likes, comments, replies, mentions, and shares will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition',
                      item.isRead
                        ? 'border-line bg-surface hover:bg-canvas'
                        : 'border-lavender/40 bg-lavender-light/18 hover:bg-lavender-light/28',
                    )}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={resolveAvatarUrl(item.actor.avatarUrl) || PRESET_AVATARS[0].src}
                        alt={item.actor.name}
                        className="size-10 rounded-full border border-line object-cover"
                      />
                      <span className="absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full border border-surface bg-surface shadow-xs">
                        <NotificationKindIcon kind={item.kind} />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-snug text-ink">
                        <span className="font-extrabold">{item.actor.name}</span>{' '}
                        <span className="text-ink-soft">{getNotificationActionText(item.kind)}</span>
                      </p>
                      {item.preview && (
                        <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                          &ldquo;{item.preview}&rdquo;
                        </p>
                      )}
                      <p className="mt-0.5 text-[10px] font-semibold text-ink-soft">
                        {formatMomentTime(item.createdAt)}
                      </p>
                    </div>

                    {item.thumbnailUrl && (
                      <div className="size-11 shrink-0 overflow-hidden rounded-xl border border-line bg-night-deep">
                        <MomentMediaImage src={item.thumbnailUrl} alt="Moment thumbnail" />
                      </div>
                    )}

                    {!item.isRead && (
                      <span className="size-2 shrink-0 rounded-full bg-rose-500" aria-label="Unread" />
                    )}
                  </button>
                ))
              )}

              {notificationsHasMore && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={notificationsLoadingMore}
                    onClick={() => void loadMoreNotifications()}
                    className="rounded-full border border-line bg-canvas px-4 py-1.5 text-xs font-bold text-plum-text"
                  >
                    {notificationsLoadingMore ? 'Loading...' : 'Load more'}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
