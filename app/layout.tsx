import type { Metadata } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './style.css'
export const metadata: Metadata = {
  title: 'ShareKit — Northfield Workshop',
  description: 'Browse shared workshop tools and find equipment for your next project.',
  robots: { index: false, follow: false },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
