type ProductGridSkeletonProps = {
  count?: number;
};

export default function ProductGridSkeleton({ count = 8 }: ProductGridSkeletonProps) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={`product-grid-skeleton-${index}`}
          className="h-[21.5rem] overflow-hidden rounded-[1.8rem] border border-white/60 bg-white/70 p-4 shadow-[0_22px_55px_-42px_rgba(7,26,19,0.22)] backdrop-blur"
        >
          <div className="h-full animate-pulse">
            <div className="h-36 rounded-[1.2rem] bg-[linear-gradient(90deg,rgba(232,238,233,0.9),rgba(245,248,245,0.95),rgba(232,238,233,0.9))]" />
            <div className="mt-4 h-4 w-24 rounded-full bg-[#e7ece7]" />
            <div className="mt-3 h-5 w-4/5 rounded-full bg-[#e7ece7]" />
            <div className="mt-2 h-4 w-2/3 rounded-full bg-[#eef2ee]" />
            <div className="mt-6 h-10 rounded-full bg-[#e7ece7]" />
          </div>
        </div>
      ))}
    </div>
  );
}
