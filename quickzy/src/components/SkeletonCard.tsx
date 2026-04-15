'use client'

import React from 'react'

function SkeletonPulse({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-800 dark:via-gray-700 dark:to-gray-800 ${className}`}
      style={{
        backgroundSize: '200% 100%',
        animation: 'shimmer 1.5s ease-in-out infinite',
      }}
    />
  )
}

export default function SkeletonCard() {
  return (
    <div className="flex flex-col overflow-hidden rounded-[1.35rem] border border-[#dce6dc] bg-white shadow-sm dark:border-[#24342d] dark:bg-[#0d1412]">
      {/* Image skeleton with warm-white background */}
      <div className="relative aspect-[5/4] border-b border-black/5 dark:border-white/10" style={{ backgroundColor: '#F5F1EB' }}>
        <SkeletonPulse className="absolute inset-6 !rounded-xl !bg-[#e8e2d8] dark:!bg-[#1a1f1c]" />
      </div>

      {/* Content skeleton */}
      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-4 pt-3">
        {/* Category badge */}
        <SkeletonPulse className="h-5 w-28 !rounded-full" />

        {/* Title */}
        <div className="space-y-1.5">
          <SkeletonPulse className="h-4 w-full" />
          <SkeletonPulse className="h-4 w-3/4" />
        </div>

        {/* Stars */}
        <div className="flex gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonPulse key={i} className="h-3.5 w-3.5 !rounded-sm" />
          ))}
          <SkeletonPulse className="ml-1 h-3.5 w-8 !rounded-sm" />
        </div>

        {/* Price */}
        <div className="flex items-center justify-end">
          <SkeletonPulse className="h-5 w-20" />
        </div>

        {/* Button */}
        <SkeletonPulse className="mt-1 h-10 w-full !rounded-full" />
      </div>

      <style jsx>{`
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
      `}</style>
    </div>
  )
}
