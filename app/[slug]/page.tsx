import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

const placeholderPages: Record<string, string> = {
  about: 'About OChat',
  contact: 'Contact',
  help: 'Help Centre',
  report: 'Report an Issue',
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
  'community-guidelines': 'Community Guidelines',
  login: 'Log In',
  signup: 'Get Started',
}

type PlaceholderPageProps = {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return Object.keys(placeholderPages).map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: PlaceholderPageProps): Promise<Metadata> {
  const { slug } = await params
  const title = placeholderPages[slug]

  return { title: title ? `${title} | OChat` : 'OChat' }
}

export default async function PlaceholderPage({ params }: PlaceholderPageProps) {
  const { slug } = await params
  const title = placeholderPages[slug]

  if (!title) notFound()

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas px-6 text-center">
      <h1 className="font-serif text-5xl font-medium text-ink">{title}</h1>
      <p className="max-w-md leading-relaxed text-ink-soft">
        {`This page is a placeholder. The full ${title} experience will be added here.`}
      </p>
      <Link
        href="/"
        className="inline-flex items-center justify-center rounded-full bg-lavender px-6 py-3 text-sm font-semibold text-surface transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        Back to OChat
      </Link>
    </main>
  )
}
