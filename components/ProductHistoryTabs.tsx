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

  return (
    <section className="panel history-panel" aria-labelledby="history-heading">
      <div className="panel-heading-row">
        <div>
          <h2 id="history-heading">History</h2>
          <p className="email-rule">Every entry is a genuine scan observation.</p>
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
            {samples.slice(0, 12).map((sample) => (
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
          {events.slice(0, 12).map((event) => (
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
          Price changes between consecutive genuine scans will appear here.
        </p>
      )}
    </section>
  );
}
