'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  AtSign,
  CornerDownRight,
  Heart,
  Loader2,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { type ChatSearchUser, searchChatUsers } from '@/lib/chat-client'
import {
  type ApiMomentComment,
  createMomentComment,
  deleteMomentComment,
  fetchCommentReplies,
  fetchMomentComments,
  fetchMomentCommentTarget,
  likeMomentComment,
  MOMENT_MEDIA_LIMITS,
  unlikeMomentComment,
} from '@/lib/moments-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'
import { formatMomentTime } from './moment-card'
import { useMoments } from './moments-provider'

export function MomentCommentsSheet() {
  const { user } = useDashboardSession()
  const {
    visibleMoments,
    commentsMomentId,
    highlightCommentId,
    closeComments,
    updateMomentCounters,
    showMomentToast,
  } = useMoments()

  const [mounted, setMounted] = useState(false)
  const [comments, setComments] = useState<ApiMomentComment[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  // Replies state keyed by parentCommentId
  const [repliesByParent, setRepliesByParent] = useState<Record<string, ApiMomentComment[]>>({})
  const [repliesCursorByParent, setRepliesCursorByParent] = useState<Record<string, string | null>>({})
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set())
  const [loadingRepliesFor, setLoadingRepliesFor] = useState<Set<string>>(new Set())

  // Composer state
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [replyTarget, setReplyTarget] = useState<{
    parentCommentId: string
    replyToUserId?: string
    replyToName: string
  } | null>(null)
  const [mentionChips, setMentionChips] = useState<Array<{ id: string; name: string; numericId: number }>>([])
  const [mentionSearchOpen, setMentionSearchOpen] = useState(false)
  const [mentionQuery, setMentionQuery] = useState('')
  const [mentionResults, setMentionResults] = useState<ChatSearchUser[]>([])

  useEffect(() => {
    setMounted(true)
  }, [])

  const targetMoment = visibleMoments.find((m) => m.id === commentsMomentId) ?? null
  const isInternalModerator = user?.officialTier === 'INTERNAL'

  const loadComments = useCallback(
    async (momentId: string, targetId?: string | null) => {
      setLoading(true)
      setErrorText(null)
      try {
        const res = await fetchMomentComments(momentId, { limit: 20 })
        let list = res.comments

        if (targetId && !list.some((c) => c.id === targetId)) {
          try {
            const targeted = await fetchMomentCommentTarget(momentId, targetId)
            if (targeted.parentComment) {
              const parent = targeted.parentComment
              if (!list.some((c) => c.id === parent.id)) {
                list = [parent, ...list]
              }
              setExpandedParents((prev) => new Set(prev).add(parent.id))
              setRepliesByParent((prev) => {
                const existing = prev[parent.id] ?? []
                if (existing.some((r) => r.id === targeted.comment.id)) return prev
                return { ...prev, [parent.id]: [targeted.comment, ...existing] }
              })
            } else {
              list = [targeted.comment, ...list]
            }
          } catch {
            // Target comment may have been deleted or become inaccessible
          }
        }

        setComments(list)
        setNextCursor(res.nextCursor)
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Could not load comments.')
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!commentsMomentId) {
      setComments([])
      setNextCursor(null)
      setRepliesByParent({})
      setRepliesCursorByParent({})
      setExpandedParents(new Set())
      setReplyTarget(null)
      setText('')
      setMentionChips([])
      setMentionSearchOpen(false)
      return
    }
    void loadComments(commentsMomentId, highlightCommentId)
  }, [commentsMomentId, highlightCommentId, loadComments])

  useEffect(() => {
    if (!highlightCommentId || loading) return
    const el = document.getElementById(`moment-comment-${highlightCommentId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightCommentId, loading, comments, repliesByParent])

  // Debounced user search for comment mentions
  useEffect(() => {
    const q = mentionQuery.trim()
    if (!q || !mentionSearchOpen) {
      setMentionResults([])
      return
    }
    let cancelled = false
    const t = window.setTimeout(() => {
      void searchChatUsers(q)
        .then((users) => {
          if (!cancelled) setMentionResults(users.slice(0, 5))
        })
        .catch(() => {
          if (!cancelled) setMentionResults([])
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [mentionQuery, mentionSearchOpen])

  const loadMoreComments = async () => {
    if (!commentsMomentId || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await fetchMomentComments(commentsMomentId, { cursor: nextCursor, limit: 20 })
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id))
        return [...prev, ...res.comments.filter((c) => !seen.has(c.id))]
      })
      setNextCursor(res.nextCursor)
    } catch {
      showMomentToast('Could not load more comments.')
    } finally {
      setLoadingMore(false)
    }
  }

  const toggleExpandReplies = async (parentCommentId: string) => {
    if (expandedParents.has(parentCommentId)) {
      setExpandedParents((prev) => {
        const next = new Set(prev)
        next.delete(parentCommentId)
        return next
      })
      return
    }

    setExpandedParents((prev) => new Set(prev).add(parentCommentId))
    if (repliesByParent[parentCommentId]) return

    setLoadingRepliesFor((prev) => new Set(prev).add(parentCommentId))
    try {
      const res = await fetchCommentReplies(parentCommentId, { limit: 20 })
      setRepliesByParent((prev) => ({ ...prev, [parentCommentId]: res.replies }))
      setRepliesCursorByParent((prev) => ({ ...prev, [parentCommentId]: res.nextCursor }))
    } catch {
      showMomentToast('Could not load replies.')
    } finally {
      setLoadingRepliesFor((prev) => {
        const next = new Set(prev)
        next.delete(parentCommentId)
        return next
      })
    }
  }

  const loadMoreReplies = async (parentCommentId: string) => {
    const cursor = repliesCursorByParent[parentCommentId]
    if (!cursor || loadingRepliesFor.has(parentCommentId)) return
    setLoadingRepliesFor((prev) => new Set(prev).add(parentCommentId))
    try {
      const res = await fetchCommentReplies(parentCommentId, { cursor, limit: 20 })
      setRepliesByParent((prev) => {
        const existing = prev[parentCommentId] ?? []
        const seen = new Set(existing.map((r) => r.id))
        return {
          ...prev,
          [parentCommentId]: [...existing, ...res.replies.filter((r) => !seen.has(r.id))],
        }
      })
      setRepliesCursorByParent((prev) => ({ ...prev, [parentCommentId]: res.nextCursor }))
    } catch {
      showMomentToast('Could not load more replies.')
    } finally {
      setLoadingRepliesFor((prev) => {
        const next = new Set(prev)
        next.delete(parentCommentId)
        return next
      })
    }
  }

  const handleToggleCommentLike = async (comment: ApiMomentComment) => {
    const nextLiked = !comment.isLiked
    const patchItem = (c: ApiMomentComment) =>
      c.id === comment.id
        ? { ...c, isLiked: nextLiked, likesCount: Math.max(0, c.likesCount + (nextLiked ? 1 : -1)) }
        : c

    if (comment.parentCommentId) {
      setRepliesByParent((prev) => ({
        ...prev,
        [comment.parentCommentId!]: (prev[comment.parentCommentId!] ?? []).map(patchItem),
      }))
    } else {
      setComments((prev) => prev.map(patchItem))
    }

    try {
      const res = nextLiked
        ? await likeMomentComment(comment.id)
        : await unlikeMomentComment(comment.id)
      const syncItem = (c: ApiMomentComment) =>
        c.id === comment.id ? { ...c, isLiked: res.isLiked, likesCount: res.likesCount } : c
      if (comment.parentCommentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [comment.parentCommentId!]: (prev[comment.parentCommentId!] ?? []).map(syncItem),
        }))
      } else {
        setComments((prev) => prev.map(syncItem))
      }
    } catch {
      // Revert on error
      if (comment.parentCommentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [comment.parentCommentId!]: (prev[comment.parentCommentId!] ?? []).map((c) =>
            c.id === comment.id ? comment : c,
          ),
        }))
      } else {
        setComments((prev) => prev.map((c) => (c.id === comment.id ? comment : c)))
      }
      showMomentToast('Could not update comment like.')
    }
  }

  const handleDeleteComment = async (comment: ApiMomentComment) => {
    if (!commentsMomentId) return
    try {
      const res = await deleteMomentComment(comment.id)
      if (comment.parentCommentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [comment.parentCommentId!]: (prev[comment.parentCommentId!] ?? []).filter(
            (r) => r.id !== comment.id,
          ),
        }))
        setComments((prev) =>
          prev.map((c) =>
            c.id === comment.parentCommentId
              ? { ...c, repliesCount: Math.max(0, c.repliesCount - 1) }
              : c,
          ),
        )
      } else {
        setComments((prev) => prev.filter((c) => c.id !== comment.id))
      }
      if (targetMoment) {
        updateMomentCounters(commentsMomentId, {
          commentsCount: Math.max(0, targetMoment.commentsCount - res.deletedCount),
        })
      }
      showMomentToast('Comment deleted')
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not delete comment.')
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!commentsMomentId || submitting) return
    const trimmed = text.trim()
    if (!trimmed) return

    setSubmitting(true)
    try {
      const created = await createMomentComment(commentsMomentId, {
        text: trimmed,
        parentCommentId: replyTarget?.parentCommentId,
        replyToUserId: replyTarget?.replyToUserId,
        mentionedUserIds: mentionChips.map((m) => m.id),
      })

      if (replyTarget) {
        const pid = replyTarget.parentCommentId
        setExpandedParents((prev) => new Set(prev).add(pid))
        setRepliesByParent((prev) => ({
          ...prev,
          [pid]: [...(prev[pid] ?? []), created],
        }))
        setComments((prev) =>
          prev.map((c) => (c.id === pid ? { ...c, repliesCount: c.repliesCount + 1 } : c)),
        )
      } else {
        setComments((prev) => [created, ...prev])
      }

      if (targetMoment) {
        updateMomentCounters(commentsMomentId, {
          commentsCount: targetMoment.commentsCount + 1,
        })
      }

      setText('')
      setReplyTarget(null)
      setMentionChips([])
      setMentionSearchOpen(false)
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Could not post comment.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {commentsMomentId && (
        <motion.div
          key="moment-comments-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-night-deep/60 backdrop-blur-xs sm:items-center"
          onClick={closeComments}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lavender sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <div>
                <h2 className="text-sm font-extrabold text-ink">Comments</h2>
                <p className="text-[11px] text-ink-soft">
                  {targetMoment?.commentsCount ?? comments.length} total
                </p>
              </div>
              <button
                type="button"
                onClick={closeComments}
                aria-label="Close comments"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
                </div>
              ) : errorText ? (
                <div className="rounded-2xl border border-line bg-canvas p-5 text-center">
                  <p className="text-xs font-bold text-ink">{errorText}</p>
                  <button
                    type="button"
                    onClick={() => void loadComments(commentsMomentId)}
                    className="mt-2 rounded-full bg-lavender px-3 py-1 text-[11px] font-bold text-white"
                  >
                    Retry
                  </button>
                </div>
              ) : comments.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-bold text-ink">No comments yet</p>
                  <p className="mt-1 text-xs text-ink-soft">Start the conversation below.</p>
                </div>
              ) : (
                comments.map((comment) => {
                  const canDelete =
                    user?.id === comment.authorId ||
                    user?.id === targetMoment?.authorId ||
                    isInternalModerator
                  const replies = repliesByParent[comment.id] ?? []
                  const isExpanded = expandedParents.has(comment.id)
                  const isLoadingReplies = loadingRepliesFor.has(comment.id)
                  const isHighlighted = highlightCommentId === comment.id

                  return (
                    <div
                      key={comment.id}
                      id={`moment-comment-${comment.id}`}
                      className={cn(
                        'space-y-2.5 rounded-2xl p-1.5 transition',
                        isHighlighted && 'bg-lavender-light/25 ring-1 ring-lavender',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <img
                          src={resolveAvatarUrl(comment.author.avatarUrl) || PRESET_AVATARS[0].src}
                          alt={comment.author.name}
                          className="size-8 shrink-0 rounded-full border border-line object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-ink">{comment.author.name}</span>
                            <span className="text-[10px] text-ink-soft">
                              {formatMomentTime(comment.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-ink">{comment.text}</p>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-bold text-ink-soft">
                            <button
                              type="button"
                              onClick={() => void handleToggleCommentLike(comment)}
                              className={cn(
                                'inline-flex items-center gap-1',
                                comment.isLiked && 'text-rose-500',
                              )}
                            >
                              <Heart
                                className={cn('size-3', comment.isLiked && 'fill-rose-500')}
                                aria-hidden="true"
                              />
                              {comment.likesCount}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReplyTarget({
                                  parentCommentId: comment.id,
                                  replyToUserId: comment.authorId,
                                  replyToName: comment.author.name,
                                })
                              }
                              className="hover:text-plum-text"
                            >
                              Reply
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(comment)}
                                aria-label="Delete comment"
                                className="inline-flex items-center gap-0.5 text-rose-500 hover:underline"
                              >
                                <Trash2 className="size-3" aria-hidden="true" />
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {comment.repliesCount > 0 && (
                        <div className="pl-10">
                          <button
                            type="button"
                            onClick={() => void toggleExpandReplies(comment.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-plum-text hover:underline"
                          >
                            <CornerDownRight className="size-3" aria-hidden="true" />
                            {isExpanded
                              ? 'Hide replies'
                              : `View ${comment.repliesCount} ${comment.repliesCount === 1 ? 'reply' : 'replies'}`}
                          </button>
                        </div>
                      )}

                      {/* One-level nested replies */}
                      {isExpanded && (
                        <div className="space-y-2.5 border-l-2 border-lavender-light/50 pl-3.5 ml-4">
                          {isLoadingReplies && replies.length === 0 && (
                            <Loader2 className="size-4 animate-spin text-lavender" />
                          )}
                          {replies.map((reply) => {
                            const canDeleteReply =
                              user?.id === reply.authorId ||
                              user?.id === targetMoment?.authorId ||
                              isInternalModerator
                            return (
                              <div
                                key={reply.id}
                                id={`moment-comment-${reply.id}`}
                                className={cn(
                                  'flex items-start gap-2 rounded-xl p-1',
                                  highlightCommentId === reply.id &&
                                    'bg-lavender-light/25 ring-1 ring-lavender',
                                )}
                              >
                                <img
                                  src={resolveAvatarUrl(reply.author.avatarUrl) || PRESET_AVATARS[0].src}
                                  alt={reply.author.name}
                                  className="size-6.5 shrink-0 rounded-full border border-line object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-bold text-ink">
                                      {reply.author.name}
                                    </span>
                                    <span className="text-[10px] text-ink-soft">
                                      {formatMomentTime(reply.createdAt)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-ink">{reply.text}</p>
                                  <div className="mt-1 flex items-center gap-3 text-[10px] font-bold text-ink-soft">
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleCommentLike(reply)}
                                      className={cn(
                                        'inline-flex items-center gap-1',
                                        reply.isLiked && 'text-rose-500',
                                      )}
                                    >
                                      <Heart
                                        className={cn('size-2.5', reply.isLiked && 'fill-rose-500')}
                                        aria-hidden="true"
                                      />
                                      {reply.likesCount}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReplyTarget({
                                          parentCommentId: comment.id,
                                          replyToUserId: reply.authorId,
                                          replyToName: reply.author.name,
                                        })
                                      }
                                      className="hover:text-plum-text"
                                    >
                                      Reply
                                    </button>
                                    {canDeleteReply && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteComment(reply)}
                                        className="text-rose-500 hover:underline"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                          {repliesCursorByParent[comment.id] && (
                            <button
                              type="button"
                              onClick={() => void loadMoreReplies(comment.id)}
                              className="text-[11px] font-bold text-plum-text hover:underline"
                            >
                              {isLoadingReplies ? 'Loading...' : 'Load more replies'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })
              )}

              {nextCursor && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadMoreComments()}
                    className="rounded-full border border-line bg-canvas px-3.5 py-1 text-[11px] font-bold text-plum-text"
                  >
                    {loadingMore ? 'Loading...' : 'Load more comments'}
                  </button>
                </div>
              )}
            </div>

            {/* Reply / Comment Composer */}
            <form onSubmit={(e) => void handleSubmit(e)} className="border-t border-line bg-surface p-3">
              {replyTarget && (
                <div className="mb-2 flex items-center justify-between rounded-xl bg-lavender-light/25 px-3 py-1.5 text-[11px] font-bold text-plum-text">
                  <span className="inline-flex items-center gap-1">
                    <CornerDownRight className="size-3" aria-hidden="true" />
                    Replying to {replyTarget.replyToName}
                  </span>
                  <button type="button" onClick={() => setReplyTarget(null)} aria-label="Cancel reply">
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {mentionChips.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1">
                  {mentionChips.map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1 rounded-full bg-lavender-light/30 px-2 py-0.5 text-[10px] font-bold text-plum-text"
                    >
                      @{m.name}
                      <button
                        type="button"
                        onClick={() => setMentionChips((prev) => prev.filter((x) => x.id !== m.id))}
                      >
                        <X className="size-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {mentionSearchOpen && (
                <div className="mb-2 rounded-2xl border border-line bg-canvas p-2">
                  <input
                    type="text"
                    value={mentionQuery}
                    onChange={(e) => setMentionQuery(e.target.value)}
                    placeholder="Search user to tag..."
                    className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
                  />
                  {mentionResults.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {mentionResults.map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                !mentionChips.some((c) => c.id === u.id) &&
                                mentionChips.length < MOMENT_MEDIA_LIMITS.maxMentions
                              ) {
                                setMentionChips((prev) => [
                                  ...prev,
                                  { id: u.id, name: u.name, numericId: u.numericId },
                                ])
                              }
                              setMentionQuery('')
                              setMentionSearchOpen(false)
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] hover:bg-surface"
                          >
                            <span className="font-bold text-ink">{u.name}</span>
                            <span className="text-ink-soft">ID: {u.numericId}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMentionSearchOpen((v) => !v)}
                  aria-label="Tag someone"
                  className={cn(
                    'grid size-9 shrink-0 place-items-center rounded-full border border-line',
                    mentionSearchOpen ? 'bg-lavender-light/30 text-plum-text' : 'bg-canvas text-ink-soft',
                  )}
                >
                  <AtSign className="size-4" aria-hidden="true" />
                </button>
                <input
                  type="text"
                  maxLength={500}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    replyTarget ? `Reply to ${replyTarget.replyToName}...` : 'Add a comment...'
                  }
                  className="min-w-0 flex-1 rounded-full border border-line bg-canvas px-4 py-2 text-xs text-ink outline-none focus:border-lavender"
                />
                <button
                  type="submit"
                  disabled={!text.trim() || submitting}
                  aria-label="Post comment"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-r from-lavender to-plum-text text-white disabled:opacity-40"
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
