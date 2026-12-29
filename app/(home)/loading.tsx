import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/Skeleton";

export default function HomeLoading() {
  return (
    <>
      <AppHeader />
      <main className="shell route-loading" id="main-content" tabIndex={-1} aria-busy="true" aria-label="Loading home">
        <div className="hero-grid">
          <div className="hero-copy-block">
            <Skeleton className="skeleton-line skeleton-line-sm" />
            <Skeleton className="skeleton-line skeleton-line-lg" />
            <Skeleton className="skeleton-line" />
            <Skeleton className="skeleton-line skeleton-line-sm" />
          </div>
          <Skeleton className="skeleton-hero" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
