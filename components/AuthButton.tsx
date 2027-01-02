import type { Session } from "next-auth";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { AccountMenu } from "@/components/AccountMenu";
import { GoogleSignInPill } from "@/components/GoogleSignInPill";
import { GoogleSignOutButton } from "@/components/GoogleSignOutButton";
import { Icon } from "@/components/Icons";

export async function AuthButton({ session }: { session?: Session | null } = {}) {
  const currentSession: Session | null = session === undefined ? await auth() : session;
  const googleReady = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

  if (!googleReady) {
    return (
      <div
        className="auth-pill disabled"
        title="Google sign-in isn't available right now"
        role="status"
        aria-label="Google sign-in isn't available right now"
      >
        <span className="auth-dot" aria-hidden="true" />
        <span>Sign-in unavailable</span>
      </div>
    );
  }

  if (!currentSession?.user) {
    // Browser-native Google prompt: mobile shows the account sheet from the
    // bottom, desktop uses the built-in browser flow - no popup window/tab in
    // the primary path, with same-tab OAuth only as a last resort.
    return <GoogleSignInPill clientId={process.env.GOOGLE_CLIENT_ID ?? ""} />;
  }

  const displayName = currentSession.user.name || currentSession.user.email || "Signed in";
  const email = currentSession.user.email || "Google account";

  return (
    <AccountMenu>
      <summary className="user-chip" aria-label="Open account menu" aria-haspopup="menu" title={displayName}>
        {currentSession.user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={currentSession.user.image} alt="" width={30} height={30} />
        ) : (
          <span className="avatar-fallback">{displayName.charAt(0).toUpperCase()}</span>
        )}
        <span className="user-name">{displayName}</span>
        <Icon name="chevron" size={14} />
      </summary>
      <div className="account-popover">
        <div className="account-summary">
          <strong>{displayName}</strong>
          <span>{email}</span>
        </div>
        <form
          action={async () => {
            "use server";
            // Never let Auth.js derive the redirect from AUTH_URL/NEXTAUTH_URL:
            // clear the session, then redirect to this site's same-origin home.
            await signOut({ redirect: false });
            redirect("/");
          }}
        >
          <GoogleSignOutButton className="account-action">
            <Icon name="logout" size={15} />
            <span>Sign out</span>
          </GoogleSignOutButton>
        </form>
      </div>
    </AccountMenu>
  );
}
