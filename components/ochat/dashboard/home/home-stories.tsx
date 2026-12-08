'use client'

import { Plus, X } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'

import { currentUserStory, homeStories, type HomeStory } from '@/Data/home-dummy-data'
import { cn } from '@/lib/utils'

export function HomeStories() {
  const [activeStory, setActiveStory] = useState<HomeStory | null>(null)
  const [seenNames, setSeenNames] = useState<string[]>([])

  const openStory = (story: HomeStory) => {
    setActiveStory(story)
    setSeenNames((prev) => (prev.includes(story.name) ? prev : [...prev, story.name]))
  }

  return (
    <section aria-label="Stories" className="pt-5">
      <ul className="flex gap-3.5 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {/* Current user: Add Story */}
        <li className="flex shrink-0 flex-col items-center gap-1.5">
          <button
            type="button"
            aria-label="Add your story"
            className="relative grid size-[68px] place-items-center rounded-full bg-surface p-[3px] shadow-card ring-1 ring-line transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="relative size-full overflow-hidden rounded-full">
              <Image
                src={currentUserStory.image}
                alt="Your profile"
                fill
                sizes="68px"
                className="object-cover"
              />
            </span>
            <span
              aria-hidden="true"
              className="absolute right-0 bottom-0 grid size-5.5 place-items-center rounded-full bg-rose-500 text-surface ring-2 ring-surface"
            >
              <Plus className="size-3.5 stroke-[3]" />
            </span>
          </button>
          <span className="max-w-[70px] truncate text-xs font-medium text-ink">{currentUserStory.name}</span>
        </li>

        {/* Other user stories */}
        {homeStories.map((story) => {
          const isSeen = seenNames.includes(story.name)
          return (
            <li key={story.name} className="flex shrink-0 flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => openStory(story)}
                aria-label={`View ${story.name}'s story`}
                className={cn(
                  'grid size-[68px] place-items-center rounded-full p-[2.5px] shadow-card transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  isSeen
                    ? 'bg-line'
                    : 'bg-linear-to-tr from-amber-400 via-rose-500 to-purple-500',
                )}
              >
                <span className="relative size-full overflow-hidden rounded-full bg-surface p-[2px]">
                  <span className="relative block size-full overflow-hidden rounded-full">
                    <Image
                      src={story.image}
                      alt={`${story.name}'s story`}
                      fill
                      sizes="68px"
                      className="object-cover"
                    />
                  </span>
                </span>
              </button>
              <span className="max-w-[70px] truncate text-xs font-medium text-ink">{story.name}</span>
            </li>
          )
        })}
      </ul>

      {/* Compact Story Viewer Modal */}
      {activeStory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeStory.name}'s story`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-night-deep/80 p-4 backdrop-blur-sm"
          onClick={() => setActiveStory(null)}
        >
          <div
            className="relative aspect-[9/14] w-full max-w-xs overflow-hidden rounded-3xl bg-night-room shadow-phone"
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={activeStory.image}
              alt={`${activeStory.name}'s story`}
              fill
              sizes="320px"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-linear-to-b from-night-deep/65 via-transparent to-night-deep/80"
            />

            <div className="relative z-10 flex items-center justify-between p-4">
              <div className="flex items-center gap-2.5">
                <span className="relative size-8 overflow-hidden rounded-full ring-2 ring-surface">
                  <Image src={activeStory.image} alt="" fill sizes="32px" className="object-cover" />
                </span>
                <span className="text-sm font-bold text-surface">{activeStory.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                aria-label="Close story"
                className="grid size-8 place-items-center rounded-full bg-surface/20 text-surface backdrop-blur-md hover:bg-surface/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-0 z-10 p-4">
              <p className="text-sm font-medium text-surface drop-shadow-xs">{activeStory.caption}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
