"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { TrackForm } from "@/components/TrackForm";
import { extractProductUrl } from "@/lib/store-shared";

type TriggerProps = {
  label?: string;
  showIcon?: boolean;
  className?: string;
  variant?: "button" | "icon";
};

/** Open the singleton quick-add dialog from anywhere on the page. */
export function openQuickAdd(url = "") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("pricetracked:open-add", { detail: { url } }));
}

/** Button that opens the shared quick-add dialog. Mount the dialog only once. */
export function QuickAddTrigger({
  label = "Add product",
  showIcon = true,
  className = "button button-primary quick-add-button",
  variant = "button"
}: TriggerProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => openQuickAdd("")}
      aria-haspopup="dialog"
      aria-label={label}
      title={variant === "icon" ? label : undefined}
    >
      {showIcon ? <Icon name="plus" size={variant === "icon" ? 18 : 16} /> : null}
      {variant === "icon" ? null : <span>{label}</span>}
    </button>
  );
}

/**
 * One shared quick-add dialog for the whole app. Mounted once in AppHeader;
 * listens for the open event, ?add=1 links and global product-URL pastes.
 */
export function QuickAddDialog({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const [initialUrl, setInitialUrl] = useState("");
  const [sessionKey, setSessionKey] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const openSheet = useCallback((url = "") => {
    setInitialUrl(url);
    setSessionKey((key) => key + 1);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onOpenEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ url?: string }>).detail;
      openSheet(detail?.url ?? "");
    };
    window.addEventListener("pricetracked:open-add", onOpenEvent);
    return () => window.removeEventListener("pricetracked:open-add", onOpenEvent);
  }, [openSheet]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("add") === "1") {
        openSheet("");
        params.delete("add");
        const query = params.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      }
    } catch {
      // Ignore URL parsing failures.
    }
  }, [openSheet]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (open) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const text = event.clipboardData?.getData("text") ?? "";
      const url = extractProductUrl(text);
      if (url) {
        event.preventDefault();
        openSheet(url);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [open, openSheet]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      requestAnimationFrame(() => {
        dialog.querySelector<HTMLInputElement>(".search-input")?.focus();
      });
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="glass-dialog quick-add-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        setOpen(false);
      }}
      onClose={() => setOpen(false)}
      onPointerDown={(event) => {
        if (event.target === dialogRef.current) setOpen(false);
      }}
    >
      <div className="dialog-head">
        <div>
          <p className="eyebrow">Add a product</p>
          <h2 id={titleId}>Paste a product link</h2>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={() => setOpen(false)}
          aria-label="Close quick add"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="dialog-body">
        <TrackForm
          key={sessionKey}
          signedIn={signedIn}
          initialUrl={initialUrl}
          onSubmitted={() => setOpen(false)}
        />
      </div>
    </dialog>
  );
}
