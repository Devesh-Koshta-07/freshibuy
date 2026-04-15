export default function Loading() {
  const glass =
    'relative overflow-hidden rounded-[1.85rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

  return (
    <div className="mx-auto max-w-6xl">
        <div className={`${glass} animate-pulse p-6 sm:p-8`}>
          <div className="h-3 w-32 rounded-full bg-emerald-900/10 dark:bg-white/10" />
          <div className="mt-4 h-10 w-72 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
          <div className="mt-4 h-4 w-full max-w-xl rounded-full bg-emerald-900/10 dark:bg-white/10" />

          <div className="mt-7 grid gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-[1.5rem] border border-white/55 bg-white/60 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5"
              >
                <div className="h-3 w-20 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                <div className="mt-2 h-7 w-12 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 space-y-6">
          {[0, 1].map((card) => (
            <div key={card} className={`${glass} animate-pulse p-6 sm:p-7`}>
              <div className="flex flex-col gap-5 border-b border-black/5 pb-6 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2">
                  <div className="h-3 w-24 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                  <div className="h-7 w-56 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
                </div>
                <div className="h-11 w-full rounded-2xl bg-emerald-900/10 dark:bg-white/10 sm:w-60" />
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="space-y-5">
                  <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                    <div className="h-3 w-36 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-4 space-y-3">
                      {[0, 1, 2].map((row) => (
                        <div key={row} className="h-4 w-full rounded-full bg-emerald-900/10 dark:bg-white/10" />
                      ))}
                    </div>
                  </div>
                  <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                    <div className="h-3 w-28 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-4 h-10 w-full rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                    <div className="h-3 w-28 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-4 h-2 w-full rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-4 grid grid-cols-5 gap-2">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-12 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
                      ))}
                    </div>
                  </div>
                  <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                    <div className="h-3 w-28 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-4 h-4 w-40 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {[0, 1, 2, 3].map((btn) => (
                        <div key={btn} className="h-11 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
    </div>
  )
}
