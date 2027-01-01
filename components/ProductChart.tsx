"use client";

import { useId, useMemo, useState } from "react";
import { Icon } from "@/components/Icons";
import { PriceChart } from "@/components/PriceChart";
import { ChartRangeTabs } from "@/components/ChartRangeTabs";

export type ChartSample = {
  price: number;
  capturedAt: string;
  source?: "direct" | "proxy";
};

const RANGES = [
  { id: "7d", label: "7D", days: 7 },
  { id: "30d", label: "30D", days: 30 },
  { id: "all", label: "ALL", days: 0 }
] as const;

/**
 * History chart with a client-side range window: switching windows filters
 * the already-loaded snapshots by age, keeping chart state (hover) alive.
 */
export function ProductChart({
  samples,
  currency,
  mrp,
  targetPrice,
  usualPrice
}: {
  samples: ChartSample[];
  currency: string;
  mrp?: number;
  targetPrice?: number;
  usualPrice?: number;
}) {
  const [rangeId, setRangeId] = useState<string>("all");
  const panelId = useId();

  const range = useMemo(
    () => RANGES.find((r) => r.id === rangeId) ?? RANGES[RANGES.length - 1],
    [rangeId]
  );

  const visibleSamples = useMemo(() => {
    if (range.days === 0) return samples;
    const cutoff = Date.now() - range.days * 24 * 60 * 60 * 1000;
    return samples.filter((sample) => new Date(sample.capturedAt).getTime() >= cutoff);
  }, [samples, range]);

  return (
    <>
      <ChartRangeTabs
        ranges={[...RANGES]}
        value={rangeId}
        onChange={(id) => setRangeId(id)}
        controlsId={`${panelId}-tabs`}
      />
      <p className="sr-only" role="status" aria-live="polite">
        Showing {range.label === "ALL" ? "all observed history" : `the last ${range.label}`} —{" "}
        {visibleSamples.length} {visibleSamples.length === 1 ? "observation" : "observations"}.
      </p>
      {visibleSamples.length === 0 && samples.length > 0 ? (
        <div className="chart-empty" id={panelId}>
          <span className="empty-icon"><Icon name="trend" size={18} /></span>
          <p>No observations in this range.</p>
          <button type="button" className="button button-secondary" onClick={() => setRangeId("all")}>
            Show ALL history
          </button>
        </div>
      ) : (
        <PriceChart
          samples={visibleSamples}
          currency={currency}
          mrp={mrp}
          targetPrice={targetPrice}
          usualPrice={usualPrice}
        />
      )}
    </>
  );
}
