"use client";

import type { ReactNode } from "react";

/** Submit button that clears Google's remembered account before signing out. */
export function GoogleSignOutButton({
  className,
  children
}: {
  className?: string;
  children: ReactNode;
}) {
  const handleClick = () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Ignore when Google Identity Services isn't loaded.
    }
  };

  return (
    <button className={className} type="submit" onClick={handleClick}>
      {children}
    </button>
  );
}
