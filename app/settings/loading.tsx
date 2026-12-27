import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/Skeleton";

export default function SettingsLoading() {
  return (
    <>
      <AppHeader />
      <main className="shell route-loading" id="main-content" tabIndex={-1} aria-busy="true" aria-label="Loading settings">
        <div className="workspace-head">
          <Skeleton className="skeleton-line skeleton-line-lg" />
          <Skeleton className="skeleton-line skeleton-line-sm" />
        </div>
        <div className="settings-grid">
          <div className="settings-panel">
            <Skeleton className="skeleton-line skeleton-line-lg" />
            <Skeleton className="skeleton-line" />
            <Skeleton className="skeleton-line skeleton-line-sm" />
          </div>
          <div className="settings-panel">
            <Skeleton className="skeleton-line skeleton-line-lg" />
            <Skeleton className="skeleton-line" />
            <Skeleton className="skeleton-line skeleton-line-sm" />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
