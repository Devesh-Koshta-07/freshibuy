import Link from 'next/link'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'

import { auth } from '@/auth'
import CategorySidebar from '@/components/CategorySidebar'
import EditRoleMobile from '@/components/EditRoleMobile'
import DeferredGeoUpdater from '@/components/DeferredGeoUpdater'
import Nav from '@/components/Nav'
import ProgressiveProductGrid from '@/components/ProgressiveProductGrid'
import Shelf from '@/components/Shelf'
import connectDB from '@/lib/db'
import { getPublicCatalogItems, type DashboardCatalogItem } from '@/lib/dashboard/catalog'
import { CATEGORY_META, getCategoryMetaBySlug } from '@/lib/dashboard/categoryMeta'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'Unknown database error'
}

const normalizeRole = (role: unknown): IUser['role'] =>
  role === 'admin' || role === 'user' || role === 'deliveryboy' || role === 'deliveryBoy'
    ? role === 'deliveryBoy'
      ? 'deliveryboy'
      : role
    : 'user'

const parsePrice = (value: unknown) => {
  if (typeof value !== 'string') return Number.NaN
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : Number.NaN
}

function DatabaseUnavailable({ user }: { user: IUser }) {
  return (
    <>
      <Nav user={user} />
      <main className="min-h-screen bg-[#F6F9F7] px-4 pb-16 pt-32 dark:bg-[#0b1110] sm:px-6">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-[1.75rem] border border-amber-200 bg-white/85 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-700/85 dark:text-amber-300/85">
            Database unavailable
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50 sm:text-3xl">
            We couldn&apos;t connect to MongoDB right now.
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#4b6357] dark:text-white/60">
            Please verify <code>MONGODB_URL</code> in <code>.env.local</code>, then refresh this page.
          </p>
        </div>
      </main>
    </>
  )
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const categoryMeta = getCategoryMetaBySlug(slug)

  if (!categoryMeta) {
    notFound()
  }

  const session = await auth()
  const sessionUser = session?.user

  if (!sessionUser?.id) {
    redirect('/signin')
  }

  const fallbackUser: IUser = {
    _id: sessionUser.id,
    name: sessionUser.name ?? 'Freshiby User',
    email: sessionUser.email ?? '',
    role: normalizeRole(sessionUser.role),
    image: sessionUser.image ?? undefined,
  }

  let user = null

  try {
    await connectDB()
    user = await User.findById(sessionUser.id)
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('[dashboard/category] Failed to connect to MongoDB:', getErrorMessage(error))
    }
    return <DatabaseUnavailable user={fallbackUser} />
  }

  if (!user) {
    redirect('/signin')
  }

  const incomplete = !user.mobile || !user.role || (!user.mobile && user.role === 'user')
  if (incomplete) {
    return <EditRoleMobile />
  }

  if (user.role !== 'user') {
    redirect('/dashboard')
  }

  const plainUser = JSON.parse(JSON.stringify(user)) as IUser

  let catalogItems: DashboardCatalogItem[] = []
  try {
    catalogItems = await getPublicCatalogItems()
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('[dashboard/category] Failed to load groceries:', getErrorMessage(error))
    }
  }
  const categoryItems = catalogItems.filter((item) => item.category === categoryMeta.name)
  const discountPicks = categoryItems.filter((item) => Number(item.discountPercent ?? 0) > 0).slice(0, 10)
  const budgetPicks = categoryItems
    .filter((item) => {
      const amount = parsePrice(item.price)
      return Number.isFinite(amount) && amount <= 120
    })
    .slice(0, 10)
  const newestPicks = categoryItems.slice(0, 12)

  const sidebarCategories = CATEGORY_META.map((entry) => ({
    slug: entry.slug,
    name: entry.name,
    railLabel: entry.railLabel,
    title: entry.title,
    subtitle: entry.subtitle,
    accent: entry.accent,
    accentBg: entry.accentBg,
    itemCount: catalogItems.filter((item) => item.category === entry.name).length,
    previewImage: catalogItems.find((item) => item.category === entry.name)?.image,
  }))
  const CategoryIcon = categoryMeta.icon

  return (
    <>
      <DeferredGeoUpdater userId={String(plainUser._id)} role={normalizeRole(plainUser.role)} />
      <Nav user={plainUser} />

      <main className="min-h-screen bg-[#F6F9F7] px-4 pb-20 pt-28 dark:bg-[#0b1110] sm:px-6">
        <div className="mx-auto w-full max-w-[92rem]">
          <div className="grid gap-6 lg:grid-cols-[11.5rem_minmax(0,1fr)]">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <CategorySidebar categories={sidebarCategories} activeSlug={categoryMeta.slug} />
            </div>

            <div className="min-w-0 space-y-8">
              <section className="overflow-hidden rounded-[2rem] border border-[#dfe5de] bg-[linear-gradient(180deg,#ffffff_0%,#f7f8f6_100%)] shadow-[0_24px_60px_-42px_rgba(15,23,20,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#0f1814_0%,#09100d_100%)]">
                <div className="bg-[radial-gradient(circle_at_top_right,rgba(105,183,52,0.08),transparent_24%),radial-gradient(circle_at_18%_18%,rgba(255,255,255,0.04),transparent_22%)] p-6 sm:p-8">
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-2 rounded-full border border-[#dce4da] bg-[#f3f7f1] px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#5f7a68] transition hover:bg-[#eaf1e7] dark:border-white/10 dark:bg-white/6 dark:text-white/72 dark:hover:bg-white/10"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to dashboard
                  </Link>

                  <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-4xl">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#dce4da] bg-[#f3f7f1] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5f7a68] dark:border-white/10 dark:bg-white/6 dark:text-white/70">
                        <CategoryIcon className={`h-3.5 w-3.5 ${categoryMeta.accent}`} />
                        Category page
                      </div>
                      <h1 className="mt-4 text-[2.15rem] font-semibold leading-[0.98] tracking-[-0.05em] text-[#15271e] dark:text-white sm:text-[2.8rem] lg:text-[3.5rem]">
                        Buy {categoryMeta.name} Online
                      </h1>
                      <p className="mt-4 max-w-2xl text-sm leading-7 text-[#5f6e64] dark:text-white/62 sm:text-base sm:leading-8">
                        {categoryMeta.subtitle}
                      </p>
                    </div>

                    <Link
                      href="#all-category-items"
                      className="group inline-flex items-center gap-2 self-start rounded-full bg-[#16281f] px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_38px_-24px_rgba(15,23,20,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#203328] dark:bg-white dark:text-[#10251b] dark:hover:bg-[#eef6f0]"
                    >
                      Shop category
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </Link>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <div className="rounded-full border border-[#dce4da] bg-[#f3f7f1] px-4 py-2 text-sm font-semibold text-[#223329] dark:border-white/10 dark:bg-white/6 dark:text-white">
                      {categoryItems.length} items in this aisle
                    </div>
                    <div className="rounded-full border border-[#dce4da] bg-[#f3f7f1] px-4 py-2 text-sm font-semibold text-[#6d7b72] dark:border-white/10 dark:bg-white/6 dark:text-white/72">
                      Suggestions stay inside this category
                    </div>
                  </div>
                </div>
              </section>

              {categoryItems.length ? (
                <>
                  <Shelf
                    id={`${categoryMeta.slug}-fresh-picks`}
                    title={`Top picks in ${categoryMeta.railLabel}`}
                    subtitle="A quick suggestion shelf built from the strongest items in this aisle."
                    eyebrow="Suggestions"
                    items={newestPicks}
                  />

                  {discountPicks.length ? (
                    <Shelf
                      id={`${categoryMeta.slug}-deals`}
                      title={`Deals in ${categoryMeta.railLabel}`}
                      subtitle="Discounted picks from the same category, ready for faster add-to-cart decisions."
                      eyebrow="Best offers"
                      items={discountPicks}
                    />
                  ) : null}

                  {budgetPicks.length ? (
                    <Shelf
                      id={`${categoryMeta.slug}-budget`}
                      title={`Budget picks in ${categoryMeta.railLabel}`}
                      subtitle="Lower-price choices from this aisle so users can stay focused without leaving the page."
                      eyebrow="Value shelf"
                      items={budgetPicks}
                    />
                  ) : null}

                  <section
                    id="all-category-items"
                    className="rounded-[2rem] border border-[#d8e4db] bg-[linear-gradient(180deg,rgba(255,255,255,0.95)_0%,rgba(247,250,248,0.98)_100%)] p-5 shadow-[0_28px_80px_-52px_rgba(7,26,19,0.42)] ring-1 ring-white/70 dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(13,20,18,0.92)_0%,rgba(9,15,13,0.98)_100%)] dark:ring-white/5 sm:p-6"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div className="max-w-2xl">
                        <div className="flex items-center gap-3">
                          <div className="h-7 w-1 rounded-full bg-gradient-to-b from-emerald-500 to-lime-400" />
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-700/85 dark:text-emerald-300/85">
                            Full category
                          </p>
                        </div>
                        <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50 sm:text-3xl">
                          All {categoryMeta.railLabel} items
                        </h2>
                        <p className="mt-2 text-sm leading-7 text-[#4b6357] dark:text-white/60 sm:text-[0.95rem]">
                          This page stays inside one category, with the aisle rail fixed on the side while users
                          scroll through products.
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                        <Sparkles className="h-4 w-4" />
                        {categoryItems.length} products
                      </div>
                    </div>

                    <div className="mt-6">
                      <ProgressiveProductGrid
                        items={categoryItems}
                        initialCount={12}
                        incrementCount={8}
                        className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
                      />
                    </div>
                  </section>
                </>
              ) : (
                <section className="rounded-[2rem] border border-dashed border-emerald-200 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-white/5">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700/85 dark:text-emerald-300/85">
                    Empty aisle
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50">
                    No products available in {categoryMeta.railLabel} yet.
                  </h2>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-[#4b6357] dark:text-white/60">
                    The dedicated page is ready and the category rail will stay pinned on the side. As soon as store
                    admins add items to this category, they will show up here automatically.
                  </p>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  )
}

