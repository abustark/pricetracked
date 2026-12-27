"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { TrackForm } from "@/components/TrackForm";
import { extractProductUrl } from "@/lib/store-shared";

type Props = {
  signedIn?: boolean;
  label?: string;
  showIcon?: boolean;
  className?: string;
  variant?: "button" | "icon" | "tab";
};

/**
 * Shared quick-add trigger + native <dialog> sheet. Listens for the header/tab
 * bar open event and global product-URL pastes outside inputs.
 */
export function QuickAddSheet({
  signedIn = false,
  label = "Add product",
  showIcon = true,
  className = "button button-primary quick-add-button",
  variant = "button"
}: Props) {
  const [open, setOpen] = useState(false);
  const [initialUrl, setInitialUrl] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const openSheet = useCallback((url = "") => {
    setInitialUrl(url);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onOpenEvent = () => openSheet("");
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
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          className={className}
          onClick={() => openSheet("")}
          aria-haspopup="dialog"
          aria-label={label}
          title={label}
        >
          {showIcon ? <Icon name="plus" size={18} /> : null}
        </button>
      ) : (
        <button
          type="button"
          className={className}
          onClick={() => openSheet("")}
          aria-haspopup="dialog"
        >
          {showIcon ? <Icon name="plus" size={16} /> : null}
          <span>{label}</span>
        </button>
      )}

      <dialog
        ref={dialogRef}
        className="glass-dialog quick-add-dialog"
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      >
        <div className="dialog-head">
          <div>
            <p className="eyebrow">Add a product</p>
            <h2 id={titleId}>Paste a product link</h2>
          </div>
          <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Close quick add">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="dialog-body">
          <TrackForm signedIn={signedIn} initialUrl={initialUrl} onSubmitted={() => setOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
