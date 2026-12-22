export type SiteLink = {
  label: string
  href: string
}

export type FooterColumn = {
  title: string
  links: SiteLink[]
}

export type FaqItem = {
  question: string
  answer: string
}

export const navLinks: SiteLink[] = [
  { label: 'Features', href: '#features' },
  { label: 'Live Rooms', href: '#live-rooms' },
  { label: 'Blind Date', href: '#blind-date' },
  { label: 'Games', href: '#games' },
  { label: 'Safety', href: '#safety' },
]

export const faqItems: FaqItem[] = [
  {
    question: 'What is OchatLive?',
    answer:
      'OchatLive is a social platform where you can chat, make video calls, join live rooms, enjoy multiplayer games and discover new connections.',
  },
  {
    question: 'Is OchatLive a dating application?',
    answer:
      'OchatLive combines social networking, live entertainment and dating experiences. You can connect with people in different ways.',
  },
  {
    question: 'What are Live Host Rooms?',
    answer:
      'Live Host Rooms are interactive spaces where hosts, guest speakers and audience members can participate in conversations and social activities.',
  },
  {
    question: 'What is Blind Date on OchatLive?',
    answer:
      'Blind Date is an experience designed to help people meet someone new through conversations and mutual comfort.',
  },
  {
    question: 'Can I play games with friends?',
    answer: 'OchatLive is designed to support multiplayer gaming and shared experiences.',
  },
  {
    question: 'Is OchatLive for adults?',
    answer: 'OchatLive is intended for adults aged 18 and above.',
  },
  {
    question: 'How do I join OchatLive?',
    answer: 'You can create an account using the available registration options.',
  },
]

export const footerColumns: FooterColumn[] = [
  {
    title: 'OchatLive',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Features', href: '#features' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Explore',
    links: [
      { label: 'Live Rooms', href: '#live-rooms' },
      { label: 'Blind Date', href: '#blind-date' },
      { label: 'Games', href: '#games' },
    ],
  },
  {
    title: 'Support',
    links: [
      { label: 'FAQ', href: '#faq' },
      { label: 'Help', href: '/help' },
      { label: 'Report an Issue', href: '/report' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms & Conditions', href: '/terms' },
      { label: 'Community Guidelines', href: '/community-guidelines' },
    ],
  },
]
