'use client'

import { ArrowLeft, CalendarClock, Loader2 } from 'lucide-react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'

import { MomentCard } from '@/components/ochat/dashboard/moments/moment-card'
import {
  mapApiMomentToPost,
  useMoments,
} from '@/components/ochat/dashboard/moments/moments-provider'
import { fetchMomentById, MomentsApiError } from '@/lib/moments-client'

export default function MomentDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { visibleMoments, upsertMoment, openComments } = useMoments()

  const momentId = params?.id ?? ''
  const targetCommentId = searchParams.get('commentId')

  const cachedMoment = visibleMoments.find((m) => m.id === momentId) ?? null
  const [loading, setLoading] = useState(!cachedMoment)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [openedTargetForId, setOpenedTargetForId] = useState<string | null>(null)

  useEffect(() => {
    if (!momentId) {
      setLoading(false)
      setErrorText('Moment not found.')
      return
    }

    const controller = new AbortController()
    setLoading((prev) => (cachedMoment ? prev : true))
    setErrorText(null)

    void fetchMomentById(momentId, { signal: controller.signal })
      .then((apiMoment) => {
        upsertMoment(mapApiMomentToPost(apiMoment))
        setErrorText(null)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof MomentsApiError) {
          setErrorText(err.message)
        } else {
          setErrorText('This Moment is unavailable or has been deleted.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [momentId, upsertMoment])

  // Auto-open comments sheet when arriving from a notification link (?commentId=...)
  useEffect(() => {
    if (cachedMoment && targetCommentId && openedTargetForId !== `${momentId}:${targetCommentId}`) {
      setOpenedTargetForId(`${momentId}:${targetCommentId}`)
      openComments(momentId, targetCommentId)
    }
  }, [cachedMoment, momentId, targetCommentId, openedTargetForId, openComments])

  return (
    <div className="flex flex-1 flex-col bg-canvas pb-8">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="grid size-9 place-items-center rounded-full border border-line bg-canvas text-ink transition hover:bg-lavender-light/25 active:scale-95"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <div>
          <h1 className="text-base font-extrabold text-ink">Post</h1>
          {cachedMoment && (
            <p className="inline-flex items-center gap-1 text-[11px] text-ink-soft">
              <CalendarClock className="size-3" aria-hidden="true" />
              {new Date(cachedMoment.createdAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>
      </header>

      <div className="px-4 pt-4">
        {loading && !cachedMoment ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-line bg-surface p-10 text-ink-soft shadow-card">
            <Loader2 className="size-6 animate-spin text-lavender" aria-hidden="true" />
            <p className="text-xs font-semibold">Loading Moment...</p>
          </div>
        ) : cachedMoment && !errorText ? (
          <MomentCard moment={cachedMoment} isDetail />
        ) : (
          <div className="rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
            <p className="text-sm font-bold text-ink">Post unavailable</p>
            <p className="mt-1 text-xs text-ink-soft">
              {errorText || 'This Post may have been deleted, hidden, or restricted.'}
            </p>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="mt-4 rounded-full bg-lavender px-4 py-2 text-xs font-extrabold text-white"
            >
              Back to Home
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
