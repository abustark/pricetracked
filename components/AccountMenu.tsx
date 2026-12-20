"use client";

import type { ReactNode } from "react";

/**
 * Client wrapper for the signed-in account dropdown. The Escape handler must
 * live in a Client Component — server components cannot pass event handlers
 * to DOM elements or client boundaries (Next.js throws a server-side
 * exception for signed-in pages otherwise).
 */
export function AccountMenu({ children }: { children: ReactNode }) {
  return (
    <details
      className="account-menu"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          (e.currentTarget as HTMLDetailsElement).open = false;
        }
      }}
    >
      {children}
    </details>
  );
}
