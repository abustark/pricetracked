"use client";

import { useRef, useState } from "react";
import { deleteAccountAction } from "@/app/actions/account";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Icon } from "@/components/Icons";

export function AccountDataPanel({ signedIn }: { signedIn: boolean }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [deleting, setDeleting] = useState(false);

  return (
    <section className="settings-panel settings-wide" id="data" aria-labelledby="data-heading">
      <div className="settings-panel-head">
        <span className="settings-icon"><Icon name="lock" size={17} /></span>
        <div>
          <h2 id="data-heading">Your data</h2>
          <p>Export or remove the watchlist and observed history tied to your account.</p>
        </div>
      </div>

      {signedIn ? (
        <>
          <div className="data-card">
            <div className="data-card-copy">
              <strong>Export watchlist and observed history</strong>
              <span>
                Download a JSON file with your products, genuine price observations, targets, alert
                events and preferences. No synthetic data is included because none exists.
              </span>
            </div>
            <a className="button button-secondary" href="/api/account/export" download>
              <Icon name="arrowUp" size={15} /> Export data
            </a>
          </div>

          <div className="data-card danger">
            <div className="data-card-copy">
              <strong>Delete account data</strong>
              <span>
                Permanently deletes your products, observed history, alerts, share links, push
                subscriptions, preferences and account record, then signs you out. Export first if
                you want a copy.
              </span>
            </div>
            <button
              type="button"
              className="button button-danger danger-outline"
              onClick={() => setConfirmOpen(true)}
              disabled={deleting}
            >
              <Icon name="trash" size={15} /> Delete account
            </button>
          </div>

          <form ref={formRef} action={deleteAccountAction} hidden>
            <input type="hidden" name="confirm" value="delete" />
          </form>

          <ConfirmDialog
            open={confirmOpen}
            title="Delete account and all data?"
            confirmLabel="Delete account"
            busyLabel="Deleting…"
            busy={deleting}
            danger
            onConfirm={() => {
              setDeleting(true);
              formRef.current?.requestSubmit();
            }}
            onClose={() => {
              if (!deleting) setConfirmOpen(false);
            }}
          >
            <p>
              This permanently removes your watchlist, observed price history, alerts, share links,
              push subscriptions, preferences and account record. This cannot be undone.
            </p>
          </ConfirmDialog>
        </>
      ) : (
        <p className="settings-note">
          You are browsing as a guest, so your watchlist lives in this browser only. Clear it from
          the watchlist row menu, or sign in with Google to manage account data here.
        </p>
      )}
    </section>
  );
}
