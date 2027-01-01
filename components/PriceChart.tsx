"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { timeScaleX } from "@/lib/chart-scale";
import { downsampleChartSamples } from "@/lib/chart-utils";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";

type ChartSample = {
  price: number;
  capturedAt: string;
  source?: "direct" | "proxy";
};

type Props = {
  samples: ChartSample[];
  currency: string;
  mrp?: number;
  targetPrice?: number;
  usualPrice?: number;
};

export function PriceChart({ samples, currency, mrp, targetPrice, usualPrice }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const crosshairRef = useRef<SVGLineElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const activeBarRef = useRef<HTMLDivElement>(null);
  const idleBarRef = useRef<HTMLDivElement>(null);
  const activeTagRef = useRef<HTMLSpanElement>(null);
  const activePriceRef = useRef<HTMLElement>(null);
  const activeDateRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingXRef = useRef<number | null>(null);
  const activeIndexRef = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [chartWidth, setChartWidth] = useState(720);
  const instructionsId = useId();
  const clipId = useId();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setChartWidth(Math.max(300, Math.min(1000, next)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const compact = chartWidth < 520;
  const width = chartWidth;
  const height = compact ? 260 : 320;
  const padLeft = compact ? 48 : 66;
  const padRight = compact ? 12 : 20;
  const padTop = 30;
  const padBottom = compact ? 34 : 40;

  const chartSamples = useMemo(() => downsampleChartSamples(samples, 220), [samples]);

  const observedMax = useMemo(() => {
    let maxValue = 0;
    for (const sample of chartSamples) if (sample.price > maxValue) maxValue = sample.price;
    for (const reference of [targetPrice, usualPrice]) {
      if (reference && reference > maxValue) maxValue = reference;
    }
    return maxValue;
  }, [chartSamples, targetPrice, usualPrice]);

  // Keep a very high MRP from flattening the observed price line: only scale
  // the axis to the MRP when it sits reasonably close to observed prices.
  const showMrpLine = Boolean(mrp && mrp > 0 && mrp <= observedMax * 1.35 && observedMax > 0);

  const prices = useMemo(() => {
    const list = chartSamples.map((sample) => sample.price);
    for (const reference of [showMrpLine ? mrp : undefined, targetPrice, usualPrice]) {
      if (reference && reference > 0) list.push(reference);
    }
    return list.length > 0 ? list : [0];
  }, [chartSamples, showMrpLine, mrp, targetPrice, usualPrice]);

  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const rawSpread = rawMax - rawMin;
  const minSpread = Math.max(Math.round(rawMax * 0.08), 25);
  const min = rawSpread < minSpread ? Math.max(0, rawMax - minSpread) : rawMin;
  const max = rawMax;
  const range = Math.max(max - min, 1);

  const yFor = (price: number) =>
    height - padBottom - ((price - min) / range) * (height - padTop - padBottom);

  const points = useMemo(() => {
    if (chartSamples.length === 0) return [];
    const times = chartSamples.map((sample) => new Date(sample.capturedAt).getTime());
    const xs = timeScaleX(times, width, padLeft, padRight);
    return chartSamples.map((sample, index) => ({
      x: xs[index],
      y: height - padBottom - ((sample.price - min) / range) * (height - padTop - padBottom),
      sample,
      index
    }));
  }, [chartSamples, min, range, width, height, padLeft, padRight, padBottom, padTop]);

  const path = useMemo(
    () => points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" "),
    [points]
  );
  const areaPath = useMemo(
    () =>
      points.length === 0
        ? ""
        : `${path} L ${points[points.length - 1].x} ${height - padBottom} L ${points[0].x} ${height - padBottom} Z`,
    [path, points, height, padBottom]
  );

  const lowIndex = useMemo(() => {
    if (points.length === 0) return -1;
    let best = 0;
    points.forEach((point, index) => {
      if (point.sample.price < points[best].sample.price) best = index;
    });
    return best;
  }, [points]);
  const highIndex = useMemo(() => {
    if (points.length === 0) return -1;
    let best = 0;
    points.forEach((point, index) => {
      if (point.sample.price > points[best].sample.price) best = index;
    });
    return best;
  }, [points]);

  useEffect(() => {
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const lines = useMemo(() => {
    const result: { key: string; y: number; color: string; dash: string; label: string }[] = [];
    if (showMrpLine && mrp && mrp > 0) {
      result.push({
        key: "mrp",
        y: yFor(mrp),
        color: "var(--warm-strong)",
        dash: "5 5",
        label: `MRP ${formatMoney(mrp, currency)}`
      });
    }
    if (targetPrice && targetPrice > 0) {
      result.push({
        key: "target",
        y: yFor(targetPrice),
        color: "var(--accent)",
        dash: "2 4",
        label: `Target ${formatMoney(targetPrice, currency)}`
      });
    }
    if (usualPrice && usualPrice > 0) {
      result.push({
        key: "usual",
        y: yFor(usualPrice),
        color: "var(--muted)",
        dash: "7 4",
        label: `Usual P75 ${formatMoney(usualPrice, currency)}`
      });
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMrpLine, mrp, targetPrice, usualPrice, min, max, currency, height, padTop, padBottom]);

  const labelYs = useMemo(() => {
    const sorted = lines
      .map((line) => ({
        key: line.key,
        y: Math.max(padTop + 11, Math.min(height - padBottom - 6, line.y - 5))
      }))
      .sort((a, b) => a.y - b.y);
    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index].y - sorted[index - 1].y < 14) {
        sorted[index].y = sorted[index - 1].y + 14;
      }
    }
    const bottom = height - padBottom - 2;
    const overflow = sorted.length > 0 ? sorted[sorted.length - 1].y - bottom : 0;
    if (overflow > 0) for (const item of sorted) item.y -= overflow;
    const map: Record<string, number> = {};
    for (const item of sorted) map[item.key] = item.y;
    return map;
  }, [lines, height, padTop, padBottom]);

  const showPoint = (index: number) => {
    const point = points[index];
    if (!point) return;
    activeIndexRef.current = index;
    const crosshair = crosshairRef.current;
    if (crosshair) {
      crosshair.setAttribute("x1", String(point.x));
      crosshair.setAttribute("x2", String(point.x));
      crosshair.style.opacity = "1";
    }
    const ring = ringRef.current;
    if (ring) {
      ring.setAttribute("cx", String(point.x));
      ring.setAttribute("cy", String(point.y));
      ring.style.opacity = "1";
    }
    if (activeTagRef.current) {
      activeTagRef.current.textContent = point.sample.source === "proxy" ? "Proxy scan" : "Direct scan";
    }
    if (activePriceRef.current) {
      activePriceRef.current.textContent = formatMoney(point.sample.price, currency);
    }
    if (activeDateRef.current) {
      activeDateRef.current.textContent = formatDateTime(point.sample.capturedAt);
    }
    if (activeBarRef.current) activeBarRef.current.hidden = false;
    if (idleBarRef.current) idleBarRef.current.hidden = true;
  };

  const hidePoint = () => {
    activeIndexRef.current = null;
    if (crosshairRef.current) crosshairRef.current.style.opacity = "0";
    if (ringRef.current) ringRef.current.style.opacity = "0";
    if (activeBarRef.current) activeBarRef.current.hidden = true;
    if (idleBarRef.current) idleBarRef.current.hidden = false;
  };

  const nearestIndex = (clientX: number): number | null => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let bestDiff = Infinity;
    for (let index = 0; index < points.length; index += 1) {
      const diff = Math.abs(points[index].x - svgX);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = index;
      }
    }
    return closest;
  };

  const handlePointerMove = (clientX: number) => {
    pendingXRef.current = clientX;
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const x = pendingXRef.current;
      pendingXRef.current = null;
      if (x == null) return;
      const index = nearestIndex(x);
      if (index != null) showPoint(index);
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    let next: number | null = activeIndexRef.current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = next == null ? 0 : Math.min(points.length - 1, next + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = next == null ? points.length - 1 : Math.max(0, next - 1);
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = points.length - 1;
    } else if (event.key === "Escape") {
      hidePoint();
      setAnnouncement("Chart inspection cleared.");
      return;
    } else {
      return;
    }
    event.preventDefault();
    showPoint(next);
    const point = points[next];
    if (point) {
      const source = point.sample.source === "proxy" ? "Proxy scan" : "Direct scan";
      setAnnouncement(
        `${formatMoney(point.sample.price, currency)} on ${formatDate(point.sample.capturedAt)}, ${source}.`
      );
    }
  };

  const ariaLabel = useMemo(() => {
    if (samples.length === 0) return "Observed price history chart with no observations yet.";
    const latest = samples[samples.length - 1];
    const low = Math.min(...samples.map((s) => s.price));
    const high = Math.max(...samples.map((s) => s.price));
    return `Observed price history chart. Latest ${formatMoney(latest.price, currency)}, lowest ${formatMoney(low, currency)}, highest ${formatMoney(high, currency)}. Use arrow keys to inspect observations.`;
  }, [samples, currency]);

  if (samples.length === 0) {
    return (
      <div className="chart-empty">
        <span className="empty-icon">
          <Icon name="trend" size={18} />
        </span>
        <p>No price history yet. Scan again to add another observation.</p>
      </div>
    );
  }

  const latest = points[points.length - 1];

  return (
    <div className="chart-wrap">
      <div className="chart-active-bar" aria-hidden="false">
        <div ref={activeBarRef} className="chart-active-info" hidden>
          <span ref={activeTagRef} className="chart-active-tag" />
          <strong ref={activePriceRef} className="chart-active-price" />
          <span ref={activeDateRef} className="chart-active-date" />
        </div>
        <div ref={idleBarRef} className="chart-active-idle">
          <Icon name="trend" size={14} />
          <span>Tap, drag or use arrow keys to inspect observations</span>
        </div>
      </div>
      <p id={instructionsId} className="sr-only">
        Interactive chart. Focus the chart and use Left and Right arrow keys to move between observations, Home and End for first and last, Escape to clear.
      </p>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</span>

      <div className="chart-svg-container" ref={wrapRef} style={{ minHeight: compact ? 180 : 240 }}>
        <svg
          ref={svgRef}
          className="chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          aria-describedby={instructionsId}
          tabIndex={0}
          onPointerMove={(event) => handlePointerMove(event.clientX)}
          onPointerDown={(event) => handlePointerMove(event.clientX)}
          onPointerLeave={hidePoint}
          onKeyDown={handleKeyDown}
          onBlur={hidePoint}
        >
          <defs>
            <linearGradient id={`chart-fill-${clipId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity=".20" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 1, 2].map((line) => {
            const ratio = line / 2;
            const y = padTop + ratio * (height - padTop - padBottom);
            const value = max - ratio * (max - min);
            return (
              <g key={line}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line)"
                  strokeDasharray="3 6"
                />
                <text x={compact ? 4 : 6} y={y + 4} fontSize={compact ? 12 : 11} fill="var(--muted)" className="chart-tick">
                  {formatMoney(value, currency)}
                </text>
              </g>
            );
          })}

          {lines.map((line) => (
            <g key={line.key}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={line.y}
                y2={line.y}
                stroke={line.color}
                strokeDasharray={line.dash}
                strokeWidth="1.5"
              />
              <text
                x={width - padRight}
                y={labelYs[line.key] ?? Math.max(padTop + 10, line.y - 5)}
                textAnchor="end"
                fontSize={compact ? 12 : 10.5}
                fill={line.color}
                fontWeight="600"
              >
                {line.label}
              </text>
            </g>
          ))}

          <path d={areaPath} fill={`url(#chart-fill-${clipId})`} />
          <path
            className="chart-line"
            d={path}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            pathLength={1}
          />

          <line
            ref={crosshairRef}
            x1={0}
            x2={0}
            y1={padTop}
            y2={height - padBottom}
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            style={{ opacity: 0 }}
          />
          <circle
            ref={ringRef}
            cx={0}
            cy={0}
            r={8}
            fill="var(--accent)"
            fillOpacity="0.18"
            stroke="var(--accent)"
            strokeWidth="1.5"
            style={{ opacity: 0 }}
          />

          {/* Special markers: lowest, highest, latest (direct dot / proxy diamond) */}
          {[lowIndex, highIndex, points.length - 1]
            .filter((value, index, list) => value >= 0 && list.indexOf(value) === index)
            .map((index) => {
              const point = points[index];
              const isProxy = point.sample.source === "proxy";
              const isLatest = index === points.length - 1;
              const isLow = index === lowIndex;
              const isHigh = index === highIndex;
              return (
                <g key={`marker-${index}`}>
                  {isProxy ? (
                    <path
                      d={`M ${point.x} ${point.y - 5.5} L ${point.x + 5.5} ${point.y} L ${point.x} ${point.y + 5.5} L ${point.x - 5.5} ${point.y} Z`}
                      fill="var(--surface-solid)"
                      stroke="var(--accent)"
                      strokeWidth="2"
                    />
                  ) : (
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={isLatest ? 5 : 4}
                      fill="var(--accent)"
                      stroke="var(--surface-solid)"
                      strokeWidth="1.5"
                    />
                  )}
                  {isLow && !isHigh ? (
                    <text x={point.x} y={Math.min(height - padBottom - 8, point.y + 16)} textAnchor="middle" fontSize="10" fill="var(--muted)">
                      Low
                    </text>
                  ) : null}
                  {isHigh && !isLow ? (
                    <text x={point.x} y={Math.max(padTop + 10, point.y - 10)} textAnchor="middle" fontSize="10" fill="var(--muted)">
                      High
                    </text>
                  ) : null}
                </g>
              );
            })}

          {chartSamples.length > 0 ? (
            <>
              <text x={padLeft} y={height - 10} fontSize="10.5" fill="var(--muted)">
                {formatDate(chartSamples[0].capturedAt)}
              </text>
              {chartSamples.length > 2 && !compact ? (
                <text x={width / 2} y={height - 10} textAnchor="middle" fontSize="10.5" fill="var(--muted)">
                  {formatDate(chartSamples[Math.floor(chartSamples.length / 2)].capturedAt)}
                </text>
              ) : null}
              <text x={width - padRight} y={height - 10} textAnchor="end" fontSize="10.5" fill="var(--muted)">
                {formatDate(chartSamples[chartSamples.length - 1].capturedAt)}
              </text>
            </>
          ) : null}
          {!latest ? null : null}
        </svg>
      </div>

      <div className="chart-caption">
        <div className="chart-legend" aria-label="Chart legend">
          <span className="legend-item">
            <span className="legend-dot filled" aria-hidden="true" /> Direct scan
          </span>
          <span className="legend-item">
            <span className="legend-diamond" aria-hidden="true" /> Proxy scan
          </span>
          {mrp ? (
            <span className="legend-item legend-mrp">
              <span className="legend-line dashed" aria-hidden="true" /> MRP
            </span>
          ) : null}
          {targetPrice ? (
            <span className="legend-item">
              <span className="legend-line dotted" aria-hidden="true" /> Target
            </span>
          ) : null}
          {usualPrice ? (
            <span className="legend-item">
              <span className="legend-line muted" aria-hidden="true" /> Usual P75
            </span>
          ) : null}
        </div>
        <span>
          {samples.length} {samples.length === 1 ? "snapshot" : "snapshots"}
        </span>
      </div>

      <details className="chart-data">
        <summary>View accessible data table</summary>
        <div className="chart-data-scroll">
          <table>
            <caption className="sr-only">Observed price history data</caption>
            <thead>
              <tr>
                <th scope="col">Observed</th>
                <th scope="col">Price</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {chartSamples
                .slice(-100)
                .reverse()
                .map((sample, index) => (
                  <tr key={`${sample.capturedAt}-${index}`}>
                    <td>{formatDateTime(sample.capturedAt)}</td>
                    <td>{formatMoney(sample.price, currency)}</td>
                    <td>{sample.source === "proxy" ? "Proxy scan" : "Direct scan"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {chartSamples.length > 100 ? (
          <p className="muted chart-data-note">Showing the latest 100 of {chartSamples.length} charted observations.</p>
        ) : null}
      </details>
    </div>
  );
}
