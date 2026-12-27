"use client";

import { useEffect } from "react";
import { initializeAppearance } from "@/lib/theme";

/** Wires OS theme + cross-tab storage sync after hydration (initial paint is inline). */
export function AppearanceBoot() {
  useEffect(() => {
    initializeAppearance();
  }, []);
  return null;
}
