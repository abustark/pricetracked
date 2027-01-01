"use client";

import { useState } from "react";
import { SegmentedControl } from "@/components/SegmentedControl";
import { formatDate, formatMoney } from "@/lib/format";

type ScanRow = {
  id: string;
  price: number;
  currency: string;
  capturedAt: string;
  source?: string;
  inStock?: boolean;
};

type PriceEventRow = {
  id: string;
  kind: string;
  fromPrice: number;
  toPrice: number;
  currency: string;
  observedAt: string;
  changePercent: number;
};

export function ProductHistoryTabs({
  samples,
  events
}: {
  samples: ScanRow[];
  events: PriceEventRow[];
}) {
  const [tab, setTab] = useState<"scans" | "changes">("scans");
  const [showAllScans, setShowAllScans] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const visibleSamples = showAllScans ? samples : samples.slice(0, 12);
  const visibleEvents = showAllEvents ? events : events.slice(0, 12);

  return (
    <section className="panel history-panel" aria-labelledby="history-heading">
      <div className="panel-heading-row">
        <div>
          <h2 id="history-heading">History</h2>
          <p className="email-rule">Scan observations and price changes.</p>
        </div>
        <SegmentedControl
          options={[
            { id: "scans", label: "Recent scans" },
            { id: "changes", label: "Price changes" }
          ]}
          value={tab}
          onChange={(id) => setTab(id as "scans" | "changes")}
          ariaLabel="History view"
        />
      </div>

      {tab === "scans" ? (
        samples.length > 0 ? (
          <ul className="samples">
            {visibleSamples.map((sample) => (
              <li className="sample-row" key={sample.id}>
                <div>
                  <span>{formatDate(sample.capturedAt)}</span>
                  <small>
                    {sample.source === "proxy" ? "Proxy scan" : "Direct scan"}
                    {sample.inStock === false ? " · Out of stock" : ""}
                  </small>
                </div>
                <strong>{formatMoney(sample.price, sample.currency)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Your first price snapshot will appear here.</p>
        )
      ) : events.length > 0 ? (
        <ul className="timeline-list">
          {visibleEvents.map((event) => (
            <li className="timeline-row" key={event.id}>
              <span className={`timeline-badge ${event.kind}`}>
                {event.kind === "drop" ? "Drop" : "Rise"}
              </span>
              <div className="timeline-detail">
                <strong>
                  {formatMoney(event.fromPrice, event.currency)} → {formatMoney(event.toPrice, event.currency)}
                </strong>
                <small className="muted">{formatDate(event.observedAt)}</small>
              </div>
              <span className={`timeline-change ${event.kind}`}>
                {event.changePercent > 0 ? "+" : ""}
                {event.changePercent}%
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          Price changes between consecutive scans will appear here.
        </p>
      )}

      {tab === "scans" && samples.length > 12 && !showAllScans ? (
        <button type="button" className="button button-ghost history-more" onClick={() => setShowAllScans(true)}>
          Show all {samples.length} scans
        </button>
      ) : null}
      {tab === "changes" && events.length > 12 && !showAllEvents ? (
        <button type="button" className="button button-ghost history-more" onClick={() => setShowAllEvents(true)}>
          Show all {events.length} changes
        </button>
      ) : null}
    </section>
  );
}
