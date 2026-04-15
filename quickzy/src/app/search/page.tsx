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
        <div className="min-h-screen bg-[#F6F9F7] dark:bg-[#0b1110] pt-24 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-3 border-orange-400 border-t-transparent rounded-full" />
        </div>
      }>
        <SearchPageClient />
      </Suspense>
    </>
  )
}
