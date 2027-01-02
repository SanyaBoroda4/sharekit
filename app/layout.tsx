import type { Metadata } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './style.css'
import './visitor.css'
export const metadata: Metadata = {
  title: 'ShareKit — Northfield Workshop',
  description: 'Browse shared workshop tools and find equipment for your next project.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'ShareKit', statusBarStyle: 'default' },
  icons: {
    icon: '/sharekit-192.png',
    apple: { url: '/sharekit-180.png', sizes: '180x180', type: 'image/png' },
  },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>{children}</body>
    </html>
  )
}
