import type { LucideIcon } from 'lucide-react'
import { Compass, LayoutGrid, MessagesSquare, Users } from 'lucide-react'

import { DiscoverPhones } from './discover-phones'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type DiscoveryFeature = {
  icon: LucideIcon
  title: string
  description: string
}

const discoveryFeatures: DiscoveryFeature[] = [
  {
    icon: Compass,
    title: 'Discover profiles',
    description: 'Browse people with interests that match yours.',
  },
  {
    icon: LayoutGrid,
    title: 'Explore social posts',
    description: 'Follow moments, photos and updates from the community.',
  },
  {
    icon: MessagesSquare,
    title: 'Interact with people',
    description: 'React to posts and start a conversation when the moment feels right.',
  },
  {
    icon: Users,
    title: 'Build connections naturally',
    description: 'Let shared rooms, games and posts lead to real conversations.',
  },
]

export function DiscoverySection() {
  return (
    <section id="discover" aria-labelledby="discover-title" className="scroll-mt-24 bg-canvas py-24 sm:py-32">
      <div className="mx-auto grid max-w-[1280px] items-center gap-16 px-5 sm:px-8 lg:grid-cols-[0.95fr_1.05fr]">
        <Reveal className="relative flex justify-center">
          <div aria-hidden="true" className="absolute inset-x-6 inset-y-10 rounded-[40px] bg-brand-romantic" />
          <DiscoverPhones />
        </Reveal>

        <div className="flex flex-col gap-10">
          <SectionHeading
            align="left"
            eyebrow="Discover"
            titleId="discover-title"
            title="There's more than one way to find your people."
            description="Explore profiles, discover moments, interact with posts and let conversations happen naturally."
          />

          <ul className="grid gap-5 sm:grid-cols-2">
            {discoveryFeatures.map((feature, index) => {
              const Icon = feature.icon

              return (
                <li key={feature.title}>
                  <Reveal delay={index * 0.08} className="h-full">
                    <div className="flex h-full flex-col gap-4 rounded-[22px] bg-surface p-6 shadow-card">
                      <span className="grid size-11 place-items-center rounded-2xl bg-lavender-light/50">
                        <Icon className="size-5 text-plum-text" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-semibold text-ink">{feature.title}</h3>
                      <p className="text-sm leading-relaxed text-ink-soft">{feature.description}</p>
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ul>

          <Reveal delay={0.2}>
            <p className="w-fit rounded-full bg-cream px-6 py-3 font-serif text-xl text-plum-text italic">
              Less swiping. More meaningful interaction.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
