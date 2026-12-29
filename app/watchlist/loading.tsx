import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton, WatchlistSkeletonRows } from "@/components/Skeleton";

export default function WatchlistLoading() {
  return (
    <>
      <AppHeader />
      <main className="shell route-loading" id="main-content" tabIndex={-1} aria-busy="true" aria-label="Loading watchlist">
        <div className="workspace-head">
          <Skeleton className="skeleton-line skeleton-line-lg" />
          <Skeleton className="skeleton-line skeleton-line-sm" />
        </div>
        <div className="kpi-strip" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="kpi-tile" key={index}>
              <Skeleton className="skeleton-line skeleton-line-sm" />
              <Skeleton className="skeleton-price" />
            </div>
          ))}
        </div>
        <section className="panel" aria-label="Loading tracked products">
          <WatchlistSkeletonRows rows={4} />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
