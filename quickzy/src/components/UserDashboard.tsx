import { Sparkles } from 'lucide-react'

import { getPublicDashboardData, type DashboardCatalogItem } from '@/lib/dashboard/catalog'

import HeroSection from './HeroSection'
import FreshibyBrowseShell from './FreshibyBrowseShell'

const sanitizeMongoUri = (text: string) =>
  text.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[mongodb-uri-redacted]')

const getErrorMessage = (error: unknown) => {
  if (!error) return 'Unknown error'
  if (error instanceof Error) return sanitizeMongoUri(error.message || error.name || 'Unknown error')
  if (typeof error === 'string') return sanitizeMongoUri(error)
  try {
    return sanitizeMongoUri(JSON.stringify(error))
  } catch {
    return 'Unknown error'
  }
}

const UserDashboard = async () => {
  let seed: DashboardCatalogItem[] = []
  let bestSellers: DashboardCatalogItem[] = []
  let loadError: unknown = null

  try {
    const data = await getPublicDashboardData()
    seed = data.items
    bestSellers = data.bestSellers
  } catch (error) {
    loadError = error
    if (process.env.NODE_ENV !== 'production') {
      console.error('[UserDashboard] Failed to load groceries:', getErrorMessage(error))
    }
    seed = []
    bestSellers = []
  }

  if (loadError) {
    const debugMessage =
      process.env.NODE_ENV !== 'production' ? getErrorMessage(loadError).slice(0, 600) : null

    return (
      <main className="min-h-screen bg-[#F6F9F7] dark:bg-[#0b1110]">
        <HeroSection />
        <div className="mx-auto w-[92%] max-w-7xl pb-24">
          <div className="mt-10 overflow-hidden rounded-[1.75rem] border border-amber-200 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-700/85 dark:text-amber-300/85">
                  Heads up
                </p>
                <h2 className="mt-2 text-xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50 sm:text-2xl">
                  We couldn&apos;t load groceries right now.
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#4b6357] dark:text-white/60">
                  Please refresh in a moment. If you&apos;re running locally, double-check your database connection
                  (`MONGODB_URL`) in `.env.local`.
                </p>
                {debugMessage ? (
                  <pre className="mt-4 overflow-x-auto rounded-2xl bg-black/5 p-4 text-xs text-black/70 dark:bg-white/10 dark:text-white/70">
                    {debugMessage}
                  </pre>
                ) : null}
              </div>
              <div className="inline-flex items-center gap-2 self-start rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-amber-200">
                <Sparkles className="h-4 w-4" />
                Retry soon
              </div>
            </div>
          </div>
        </div>
      </main>
    )
  }

  if (!seed.length) {
    return (
      <main className="min-h-screen bg-[#F6F9F7] dark:bg-[#0b1110]">
        <HeroSection />
        <div className="mx-auto w-[92%] max-w-7xl pb-24">
          <div className="mt-10 overflow-hidden rounded-[1.75rem] border border-emerald-100 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700/85 dark:text-emerald-300/85">
                  Welcome
                </p>
                <h2 className="mt-2 text-xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50 sm:text-2xl">
                  No groceries available yet.
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#4b6357] dark:text-white/60">
                  Once store admins add items, they&apos;ll show up here automatically. Try refreshing in a minute.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                <Sparkles className="h-4 w-4" />
                Check back soon
              </div>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return <FreshibyBrowseShell items={seed} bestSellers={bestSellers} />
}

export default UserDashboard
