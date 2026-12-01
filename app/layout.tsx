import type { Metadata } from 'next'
import './globals.css'
import Sidebar from '@/components/Sidebar'
import { Suspense } from 'react'

export const metadata: Metadata = {
  title: 'Rental PS',
  description: 'Sistem Manajemen Rental PlayStation',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-gray-50 text-gray-900 min-h-screen">
        <div className="flex min-h-screen">
          <Suspense fallback={null}>
            <Sidebar />
          </Suspense>
          <main className="flex-1 md:ml-56 min-w-0 pt-12 md:pt-0">
            <div className="p-4 md:p-6 max-w-7xl">
              {children}
            </div>
          </main>
        </div>
      </body>
    </html>
  )
}
