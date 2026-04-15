export default function CategoryLoading() {
  return (
    <main className="min-h-screen bg-[#F6F9F7] px-4 pb-20 pt-28 dark:bg-[#0b1110] sm:px-6">
      <div className="mx-auto w-full max-w-[92rem]">
        <div className="grid gap-6 lg:grid-cols-[11.5rem_minmax(0,1fr)]">
          <aside className="overflow-hidden rounded-[2rem] border border-[#dfe5de] bg-[linear-gradient(180deg,#ffffff_0%,#f7f8f6_100%)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#101915_0%,#0b120f_100%)]">
            <div className="border-b border-[#e6ebe5] px-4 pb-4 pt-5 dark:border-white/8">
              <div className="h-3 w-20 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
              <div className="mt-3 h-8 w-28 animate-pulse rounded-2xl bg-[#dbe5dc] dark:bg-white/10" />
            </div>

            <div className="grid gap-3 px-3 py-4">
              {Array.from({ length: 7 }).map((_, index) => (
                <div
                  key={index}
                  className="flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#edf1ec] bg-white/70 px-3 py-4 animate-pulse dark:border-white/8 dark:bg-white/5"
                >
                  <div className="h-16 w-16 rounded-[1.15rem] bg-[#dbe5dc] dark:bg-white/10" />
                  <div className="h-4 w-16 rounded-full bg-[#dbe5dc] dark:bg-white/10" />
                </div>
              ))}
            </div>
          </aside>

          <div className="space-y-8">
            <section className="overflow-hidden rounded-[2rem] border border-[#dfe5de] bg-[linear-gradient(180deg,#ffffff_0%,#f7f8f6_100%)] shadow-[0_24px_60px_-42px_rgba(15,23,20,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#0f1814_0%,#09100d_100%)]">
              <div className="p-6 sm:p-8">
                <div className="h-10 w-40 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
                <div className="mt-6 h-16 max-w-2xl animate-pulse rounded-[1.5rem] bg-[#dbe5dc] dark:bg-white/10" />
                <div className="mt-4 h-6 max-w-xl animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
              </div>
            </section>

            <section className="rounded-[2rem] border border-[#d8e4db] bg-[linear-gradient(180deg,rgba(255,255,255,0.95)_0%,rgba(247,250,248,0.98)_100%)] p-5 shadow-[0_28px_80px_-52px_rgba(7,26,19,0.42)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(13,20,18,0.92)_0%,rgba(9,15,13,0.98)_100%)] sm:p-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-4 min-[1700px]:grid-cols-5">
                {Array.from({ length: 10 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-[340px] animate-pulse rounded-[1.6rem] border border-[#dce5dd] bg-white/75 dark:border-[#24342d] dark:bg-white/5"
                  />
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
