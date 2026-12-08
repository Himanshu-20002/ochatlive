import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Manrope } from 'next/font/google'
import type { ReactNode } from 'react'

import { MotionProvider } from '@/components/ochat/motion-provider'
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
const siteTitle = 'OChat | Chat • Call • Play • Date'
const siteDescription =
  'Discover new people, join live host rooms, play multiplayer games and explore Blind Date experiences on OChat. Meet. Connect. Play. Feel the moment.'
const ogImage = '/images/ochat-logo.png'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  applicationName: 'OChat',
  keywords: ['OChat', 'social app', 'live rooms', 'video calls', 'multiplayer games', 'Blind Date', 'chat'],
  icons: {
    icon: ogImage,
    apple: ogImage,
  },
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    siteName: 'OChat',
    type: 'website',
    locale: 'en_US',
    images: [{ url: ogImage, alt: 'OChat logo' }],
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
    <html lang="en" className="bg-background">
      <body className={`${manrope.variable} ${cormorant.variable} font-sans antialiased`}>
        <MotionProvider>{children}</MotionProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
