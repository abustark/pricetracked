"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Client wrapper for the signed-in account dropdown. The Escape/outside-click
 * handlers live in a Client Component - server components cannot pass event
 * handlers to DOM elements or client boundaries.
 */
export function AccountMenu({ children }: { children: ReactNode }) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = detailsRef.current;
    if (!details) return;

    const summary = details.querySelector<HTMLElement>("summary");

    const sync = () => {
      summary?.setAttribute("aria-expanded", String(details.open));
    };
    const onToggle = () => sync();
    const onPointerDown = (event: PointerEvent) => {
      if (!details.open) return;
      if (!details.contains(event.target as Node)) details.open = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && details.open) {
        event.preventDefault();
        details.open = false;
        summary?.focus();
      }
    };

    sync();
    details.addEventListener("toggle", onToggle);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      details.removeEventListener("toggle", onToggle);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <details className="account-menu" ref={detailsRef}>
      {children}
    </details>
  );
}
