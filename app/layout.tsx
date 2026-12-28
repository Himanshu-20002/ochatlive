import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Manrope } from 'next/font/google'
import type { ReactNode } from 'react'

import { MotionProvider } from '@/components/ochat/motion-provider'
import { BRAND } from '@/lib/brand'
import './globals.css'

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
})

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
const siteTitle = `${BRAND.name} | ${BRAND.tagline}`
const siteDescription = `Discover new people, join live host rooms, play multiplayer games and explore Blind Date experiences on ${BRAND.name}. Meet. Connect. Play. Feel the moment.`
const ogImage = BRAND.logoPath

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  applicationName: BRAND.name,
  keywords: [BRAND.name, 'social app', 'live rooms', 'video calls', 'multiplayer games', 'Blind Date', 'chat'],
  icons: {
    icon: ogImage,
    apple: ogImage,
  },
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    siteName: BRAND.name,
    type: 'website',
    locale: 'en_US',
    images: [{ url: ogImage, alt: `${BRAND.name} logo` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteTitle,
    description: siteDescription,
    images: [ogImage],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#FAF7FC',
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className="bg-background">
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
      </head>
      <body className={`${manrope.variable} ${cormorant.variable} font-sans antialiased`}>
        <MotionProvider>{children}</MotionProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
