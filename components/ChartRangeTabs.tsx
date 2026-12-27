"use client";

import { SegmentedControl } from "@/components/SegmentedControl";

/**
 * Chart range selector — moves the visible history window without remounting
 * the chart. New samples stay on top; shorter windows sharpen the trend.
 */
export function ChartRangeTabs({
  ranges,
  value,
  onChange,
  controlsId
}: {
  ranges: { id: string; label: string; days: number }[];
  value: string;
  onChange: (id: string, days: number) => void;
  controlsId?: string;
}) {
  return (
    <div className="chart-range-tabs" id={controlsId}>
      <SegmentedControl
        options={ranges.map((range) => ({ id: range.id, label: range.label }))}
        value={value}
        ariaLabel="Chart time range"
        onChange={(id) => {
          const next = ranges.find((range) => range.id === id);
          if (next) onChange(next.id, next.days);
        }}
      />
    </div>
  );
}
