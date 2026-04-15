export default function Loading() {
  const glass =
    'relative overflow-hidden rounded-[1.85rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-[linear-gradient(135deg,rgba(236,253,245,0.96)_0%,rgba(240,253,250,0.96)_45%,rgba(209,250,229,0.94)_100%)] text-[#072617] dark:bg-[linear-gradient(135deg,rgba(7,17,14,1)_0%,rgba(9,28,22,1)_55%,rgba(6,34,26,1)_100%)] dark:text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-28 h-[520px] w-[520px] rounded-full bg-emerald-500/15 blur-3xl dark:bg-emerald-400/10" />
        <div className="absolute -right-40 top-[-140px] h-[560px] w-[560px] rounded-full bg-lime-400/14 blur-3xl dark:bg-lime-300/8" />
        <div className="absolute inset-0 opacity-[0.085] [background-image:radial-gradient(circle_at_1px_1px,rgba(8,25,18,0.42)_1px,transparent_0)] [background-size:20px_20px] dark:opacity-[0.11] dark:[background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)]" />
      </div>

      <main className="relative mx-auto w-[92%] max-w-6xl pb-24 pt-24 sm:pt-28">
        <div className={`${glass} animate-pulse p-6 sm:p-8`}>
          <div className="h-3 w-32 rounded-full bg-emerald-900/10 dark:bg-white/10" />
          <div className="mt-4 h-10 w-56 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
          <div className="mt-4 h-4 w-full max-w-xl rounded-full bg-emerald-900/10 dark:bg-white/10" />
          <div className="mt-2 h-4 w-full max-w-lg rounded-full bg-emerald-900/10 dark:bg-white/10" />

          <div className="mt-7 grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-white/40 bg-white/60 px-3 py-3 shadow-sm dark:border-white/10 dark:bg-white/5">
                <div className="h-3 w-16 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                <div className="mt-2 h-6 w-10 rounded-xl bg-emerald-900/10 dark:bg-white/10" />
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
                  <div className="h-7 w-48 rounded-2xl bg-emerald-900/10 dark:bg-white/10" />
                </div>
                <div className="h-10 w-full rounded-full bg-emerald-900/10 dark:bg-white/10 sm:w-40" />
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                <div className="space-y-3">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-4 rounded-3xl border border-white/50 bg-white/60 p-3 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-4"
                    >
                      <div className="flex items-center gap-4">
                        <div className="h-14 w-14 rounded-3xl bg-emerald-900/10 dark:bg-white/10 sm:h-16 sm:w-16" />
                        <div className="space-y-2">
                          <div className="h-4 w-44 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                          <div className="h-3 w-36 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                        </div>
                      </div>
                      <div className="h-4 w-16 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    </div>
                  ))}
                </div>

                <div className="space-y-5">
                  {[0, 1, 2].map((box) => (
                    <div key={box} className="rounded-[1.7rem] border border-white/45 bg-white/60 p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6">
                      <div className="h-3 w-24 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                      <div className="mt-4 h-4 w-full rounded-full bg-emerald-900/10 dark:bg-white/10" />
                      <div className="mt-2 h-4 w-5/6 rounded-full bg-emerald-900/10 dark:bg-white/10" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
