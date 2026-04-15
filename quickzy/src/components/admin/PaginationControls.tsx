'use client'

type PaginationControlsProps = {
  currentPage: number
  pageSize: number
  totalItems: number
  itemLabel: string
  onPageChange: (page: number) => void
  className?: string
}

export default function PaginationControls({
  currentPage,
  pageSize,
  totalItems,
  itemLabel,
  onPageChange,
  className,
}: PaginationControlsProps) {
  if (totalItems <= 0) return null

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const startItem = (safePage - 1) * pageSize + 1
  const endItem = Math.min(totalItems, safePage * pageSize)

  return (
    <div
      className={[
        'flex flex-col gap-3 rounded-[1.4rem] border border-white/55 bg-white/55 px-4 py-3 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:flex-row sm:items-center sm:justify-between',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <p className="text-xs font-semibold text-[#335044] dark:text-white/60">
        Showing {startItem}-{endItem} of {totalItems} {itemLabel}
      </p>

      <div className="flex items-center gap-2 self-start sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-white/55 bg-white/65 px-3 text-xs font-semibold text-[#052614] shadow-sm transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
        >
          Prev
        </button>

        <span className="text-xs font-semibold text-[#6b8176] dark:text-white/45">
          Page {safePage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-white/55 bg-white/65 px-3 text-xs font-semibold text-[#052614] shadow-sm transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
        >
          Next
        </button>
      </div>
    </div>
  )
}
