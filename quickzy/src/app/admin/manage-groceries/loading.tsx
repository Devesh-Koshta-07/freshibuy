export default function ManageGroceriesLoading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse">
      <header className="max-w-3xl">
        <div className="h-3 w-28 rounded-full bg-emerald-500/20" />
        <div className="mt-3 h-10 w-72 rounded-full bg-white/10" />
        <div className="mt-3 h-4 w-full max-w-xl rounded-full bg-white/10" />
      </header>

      <section className="mt-8 rounded-[1.9rem] border border-white/10 bg-white/5 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="h-11 w-full max-w-md rounded-2xl bg-white/10" />
          <div className="flex gap-3">
            <div className="h-8 w-20 rounded-full bg-white/10" />
            <div className="h-11 w-32 rounded-2xl bg-emerald-500/20" />
          </div>
        </div>

        <div className="mt-7 overflow-hidden rounded-3xl border border-white/10 bg-white/5">
          <div className="grid grid-cols-[1.2fr_0.9fr_0.7fr_0.6fr_0.5fr_0.7fr_0.8fr] gap-3 border-b border-white/10 px-5 py-4">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={`head-${index}`} className="h-3 rounded-full bg-white/10" />
            ))}
          </div>

          <div className="divide-y divide-white/10">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={`row-${index}`}
                className="grid grid-cols-[1.2fr_0.9fr_0.7fr_0.6fr_0.5fr_0.7fr_0.8fr] items-center gap-3 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-white/10" />
                  <div className="space-y-2">
                    <div className="h-4 w-40 rounded-full bg-white/10" />
                    <div className="h-3 w-24 rounded-full bg-white/10" />
                    <div className="h-3 w-32 rounded-full bg-white/10" />
                  </div>
                </div>
                <div className="h-4 w-32 rounded-full bg-white/10" />
                <div className="ml-auto h-4 w-20 rounded-full bg-white/10" />
                <div className="ml-auto h-4 w-10 rounded-full bg-white/10" />
                <div className="ml-auto h-4 w-12 rounded-full bg-white/10" />
                <div className="h-9 w-28 rounded-full bg-white/10" />
                <div className="ml-auto flex gap-2">
                  <div className="h-10 w-24 rounded-full bg-white/10" />
                  <div className="h-10 w-24 rounded-full bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
