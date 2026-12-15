import { Suspense } from "react";
import { WatchView } from "@/components/WatchView";

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
            <div>
              <div className="aspect-video animate-pulse rounded-thumb bg-skeleton" />
              <div className="mt-4 h-5 w-1/3 animate-pulse rounded-thumb bg-skeleton" />
            </div>
            <div className="mt-6 hidden space-y-2 lg:mt-0 lg:block">
              <div className="h-4 w-20 animate-pulse rounded-thumb bg-skeleton" />
              <div className="h-16 animate-pulse rounded-control bg-skeleton" />
              <div className="h-16 animate-pulse rounded-control bg-skeleton" />
            </div>
          </div>
        </main>
      }
    >
      <WatchView />
    </Suspense>
  );
}
