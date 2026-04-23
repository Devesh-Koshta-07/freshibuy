import GroceryItemCard from './GroceryItemCard'

type GroceryItem = {
  _id: string
  name: string
  category: string
  price: string
  unit: string
  image: string
  storeId?: string
  storeName?: string
  storeLogo?: string
  stock?: number
  discountPercent?: number
  createdAt?: string
  updatedAt?: string
}

export default function Shelf({
  id,
  title,
  subtitle,
  eyebrow,
  items,
  browseHref = '#all-groceries',
  browseLabel = 'Browse all',
}: {
  id: string
  title: string
  subtitle: string
  eyebrow: string
  items: GroceryItem[]
  browseHref?: string
  browseLabel?: string
}) {
  if (!items.length) return null

  const scrollId = `shelf-scroll-${id}`

  return (
    <section id={id} className="mt-12 scroll-mt-28 sm:mt-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="h-7 w-1 rounded-full bg-gradient-to-b from-[#F5720A] to-[#E05E00]" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#FBBF24]">
              {eyebrow}
            </p>
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
            {title}
          </h2>
          <p className="mt-2 text-sm leading-7 text-[var(--freshiby-text-muted)] sm:text-[0.95rem]">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {browseHref ? (
            <a
              href={browseHref}
              className="group/link inline-flex items-center justify-center gap-2 rounded-full border border-white/12 bg-white/6 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-white/10"
            >
              {browseLabel}
              <span aria-hidden className="transition-transform duration-300 group-hover/link:translate-x-1">{'\u2192'}</span>
            </a>
          ) : null}
        </div>
      </div>

      <div className="relative mt-6 overflow-hidden rounded-[2rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(36,51,36,0.94)_0%,rgba(15,26,15,0.98)_100%)] p-3 shadow-[0_28px_80px_-52px_rgba(0,0,0,0.34)] ring-1 ring-white/5 sm:p-4">
        <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(245,114,10,0.24)] to-transparent" />
        <div
          id={scrollId}
          className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6"
        >
          {items.map((item) => (
            <div
              key={item._id}
              className="w-[84%] flex-none snap-start sm:w-[44%] md:w-[33%] lg:w-[27%] xl:w-[22%]"
            >
              <GroceryItemCard item={item} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
