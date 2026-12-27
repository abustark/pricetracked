import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton, WatchlistSkeletonRows } from "@/components/Skeleton";

export default function AlertsLoading() {
  return (
    <>
      <AppHeader />
      <main className="shell route-loading" id="main-content" tabIndex={-1} aria-busy="true" aria-label="Loading alerts">
        <div className="workspace-head">
          <Skeleton className="skeleton-line skeleton-line-lg" />
          <Skeleton className="skeleton-line skeleton-line-sm" />
        </div>
        <section className="panel" aria-label="Loading alert inbox">
          <WatchlistSkeletonRows rows={4} />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
