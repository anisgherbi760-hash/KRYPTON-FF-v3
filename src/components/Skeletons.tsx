import React from 'react';

export const ViewCardSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Loading content"
    className="mx-auto w-full min-w-0 max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse"
  >
    <div className="h-44 sm:h-52 w-full rounded-3xl bg-[#0E1326]/90 border border-white/10" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" />
      <div className="h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" />
      <div className="h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="h-56 w-full rounded-2xl bg-[#0E1326]/75 border border-white/10" />
      <div className="h-56 w-full rounded-2xl bg-[#0E1326]/75 border border-white/10" />
    </div>
  </div>
);

export const ImageGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 animate-pulse">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="aspect-square rounded-2xl bg-[#0E1326]/85 border border-white/10"
      />
    ))}
  </div>
);
