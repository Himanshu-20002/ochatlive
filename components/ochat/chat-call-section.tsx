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
      className="scroll-mt-24 bg-surface py-14 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <SectionHeading
          eyebrow="Chat & Calling"
          titleId="chat-call-title"
          title="A conversation is just the beginning."
          description="Keep the connection going, from your first message to a face-to-face conversation."
        />

        <div className="mt-10 flex items-center justify-center sm:mt-16">
          <Reveal className="relative z-10 -mr-8 w-[142px] -rotate-3 sm:-mr-16 sm:w-[240px]">
            <div role="img" aria-label="Chat conversation with message bubbles and an attachment button">
              <PhoneFrame>
                <ChatScreen />
              </PhoneFrame>
            </div>
          </Reveal>
          <Reveal delay={0.15} className="relative z-20 w-[142px] rotate-3 sm:w-[240px]">
            <div role="img" aria-label="Video call screen with call controls">
              <PhoneFrame>
                <CallScreen />
              </PhoneFrame>
            </div>
          </Reveal>
        </div>

        <ul className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:mt-16 sm:gap-4 lg:grid-cols-4">
          {chatFeatures.map((feature, index) => {
            const Icon = feature.icon

            return (
              <li key={feature.title}>
                <Reveal delay={index * 0.08} className="h-full">
                  <div className="flex h-full flex-col items-start gap-3 rounded-[18px] border border-line bg-canvas p-4 sm:gap-4 sm:rounded-[22px] sm:p-6">
                    <span className="grid size-9 place-items-center rounded-xl bg-lavender-light/50 sm:size-11 sm:rounded-2xl">
                      <Icon className="size-4 text-plum-text sm:size-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-xs font-semibold text-ink sm:text-base">{feature.title}</h3>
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
