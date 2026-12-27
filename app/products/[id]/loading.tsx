import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/Skeleton";

export default function ProductLoading() {
  return (
    <>
      <AppHeader />
      <main className="shell route-loading" id="main-content" tabIndex={-1} aria-busy="true" aria-label="Loading product">
        <Skeleton className="skeleton-hero" />
        <Skeleton className="skeleton-panel" />
        <Skeleton className="skeleton-panel" />
      </main>
      <SiteFooter />
    </>
  );
}
