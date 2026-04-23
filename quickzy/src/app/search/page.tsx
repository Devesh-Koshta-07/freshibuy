import { Suspense } from 'react'
import SearchPageClient from '@/components/SearchPageClient'
import SiteNav from '@/components/SiteNav'

export const metadata = {
  title: 'Search Products | FRESHIBY',
  description: 'Search and filter thousands of grocery products on Freshiby.',
}

export default function SearchPage() {
  return (
    <>
      <SiteNav />
      <Suspense fallback={
        <div className="freshiby-luxe-page flex min-h-screen items-center justify-center pt-24">
          <div className="freshiby-luxe-panel flex items-center gap-3 px-5 py-4 text-sm text-white/70">
            <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#22C55E]/28 border-t-[#22C55E]" />
            Loading search
          </div>
        </div>
      }>
        <SearchPageClient />
      </Suspense>
    </>
  )
}
