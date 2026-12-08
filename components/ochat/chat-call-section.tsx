import type { LucideIcon } from 'lucide-react'
import { Handshake, ImageIcon, MessageCircle, Video } from 'lucide-react'

import { CallScreen, ChatScreen } from './app-screens'
import { PhoneFrame } from './phone-frame'
import { Reveal } from './reveal'
import { SectionHeading } from './section-heading'

type ChatFeature = {
  icon: LucideIcon
  title: string
}

const chatFeatures: ChatFeature[] = [
  { icon: MessageCircle, title: 'Personal conversations' },
  { icon: ImageIcon, title: 'Share moments' },
  { icon: Video, title: 'One-to-one video calls' },
  { icon: Handshake, title: 'Stay connected' },
]

export function ChatCallSection() {
  return (
    <section
      id="chat-call"
      aria-labelledby="chat-call-title"
      className="scroll-mt-24 bg-surface py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <SectionHeading
          eyebrow="Chat & Calling"
          titleId="chat-call-title"
          title="A conversation is just the beginning."
          description="Keep the connection going, from your first message to a face-to-face conversation."
        />

        <div className="mt-16 flex items-center justify-center">
          <Reveal className="relative z-10 -mr-10 w-[170px] -rotate-3 sm:-mr-16 sm:w-[240px]">
            <div role="img" aria-label="Chat conversation with message bubbles and an attachment button">
              <PhoneFrame>
                <ChatScreen />
              </PhoneFrame>
            </div>
          </Reveal>
          <Reveal delay={0.15} className="relative z-20 w-[170px] rotate-3 sm:w-[240px]">
            <div role="img" aria-label="Video call screen with call controls">
              <PhoneFrame>
                <CallScreen />
              </PhoneFrame>
            </div>
          </Reveal>
        </div>

        <ul className="mx-auto mt-20 grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {chatFeatures.map((feature, index) => {
            const Icon = feature.icon

            return (
              <li key={feature.title}>
                <Reveal delay={index * 0.08} className="h-full">
                  <div className="flex h-full flex-col items-start gap-4 rounded-[22px] border border-line bg-canvas p-6">
                    <span className="grid size-11 place-items-center rounded-2xl bg-lavender-light/50">
                      <Icon className="size-5 text-plum-text" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold text-ink">{feature.title}</h3>
                  </div>
                </Reveal>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
