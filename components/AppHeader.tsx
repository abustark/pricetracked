import Link from "next/link";
import { countUnreadAlerts } from "@/lib/alerts";
import { getViewer } from "@/lib/viewer";
import { AuthButton } from "@/components/AuthButton";
import { LogoMark } from "@/components/Icons";
import { MobileTabBar } from "@/components/MobileTabBar";
import { NavLinks } from "@/components/NavLinks";
import { QuickAddDialog, QuickAddTrigger } from "@/components/QuickAddSheet";
import { ThemeToggle } from "@/components/ThemeToggle";

/** Shared app shell header: sticky glass island + mobile tab bar. */
export async function AppHeader() {
  const viewer = await getViewer();
  let unreadCount = 0;
  if (viewer.signedIn && viewer.userId) {
    unreadCount = await countUnreadAlerts(viewer.userId);
  }

  return (
    <>
      <header className="site-header">
        <div className="header-island shell">
          <Link className="brand" href="/" aria-label="PriceTracked home">
            <LogoMark />
            <span>PriceTracked</span>
          </Link>
          <NavLinks unreadCount={unreadCount} />
          <div className="top-actions">
            <QuickAddTrigger
              label="Quick add"
              className="button button-primary quick-add-button"
            />
            <AuthButton session={viewer.session} />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <QuickAddDialog signedIn={viewer.signedIn} />
      <MobileTabBar unreadCount={unreadCount} />
    </>
  );
}
