export default function ProductLoading() {
  return (
    <div className="min-h-screen bg-[#f4f7f5] dark:bg-[#0a0f0d]">
      <div className="sticky top-0 z-30 border-b border-[#dce6dc] bg-white/80 backdrop-blur-xl dark:border-[#1a2620] dark:bg-[#0d1412]/80">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="h-10 w-24 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
          <div className="flex-1" />
          <div className="h-4 w-32 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="aspect-square animate-pulse rounded-3xl border border-[#dce6dc] bg-white dark:border-[#1a2620] dark:bg-white/5" />
            <div className="flex gap-3 overflow-x-auto pb-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 w-20 flex-shrink-0 animate-pulse rounded-xl border border-[#dce6dc] bg-white dark:border-[#1a2620] dark:bg-white/5"
                />
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <div className="h-8 w-28 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
            <div className="h-14 w-full max-w-xl animate-pulse rounded-[1.6rem] bg-[#dbe5dc] dark:bg-white/10" />
            <div className="h-10 w-56 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
            <div className="h-5 w-44 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
            <div className="h-14 w-full animate-pulse rounded-2xl bg-[#dbe5dc] dark:bg-white/10" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-24 animate-pulse rounded-2xl border border-[#dce6dc] bg-white dark:border-[#1a2620] dark:bg-white/5"
                />
              ))}
            </div>
            <div className="h-36 animate-pulse rounded-2xl border border-[#dce6dc] bg-white dark:border-[#1a2620] dark:bg-white/5" />
          </div>
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div
              key={index}
              className="h-[280px] animate-pulse rounded-[1.8rem] border border-[#dce6dc] bg-white dark:border-[#1a2620] dark:bg-white/5"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
