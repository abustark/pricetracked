"use client";

import type { CSSProperties } from "react";

export type SegmentOption = { id: string; label: string };

type Props = {
  options: SegmentOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
  idPrefix?: string;
};

/** Segmented pill control with a sliding indicator. */
export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  idPrefix
}: Props) {
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.id === value)
  );
  const style = {
    "--seg-count": options.length,
    "--seg-index": activeIndex
  } as CSSProperties;

  return (
    <div className={`segmented ${className}`} role="group" aria-label={ariaLabel} style={style}>
      <span className="segmented-indicator" aria-hidden="true" />
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            id={idPrefix ? `${idPrefix}-${option.id}` : undefined}
            type="button"
            className={`segmented-btn${selected ? " is-active" : ""}`}
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
