import Link from "next/link";
import type { BuyAdvice } from "@/lib/types";
import type { PriceInsight } from "@/lib/price-insights";
import { formatMoney, formatShortDate } from "@/lib/format";
import { Icon, type IconName } from "@/components/Icons";

type Props = {
  advice?: BuyAdvice;
  currency: string;
  insight?: PriceInsight;
  targetPrice?: number;
  headingLevel?: 2 | 3;
};

const CONFIDENCE_LABELS: Record<PriceInsight["confidence"], string> = {
  none: "No observations yet",
  building: "Building history",
  emerging: "Emerging history",
  established: "Established history"
};

export function BuyAdviceCard({
  advice,
  currency,
  insight,
  targetPrice,
  headingLevel = 2
}: Props) {
  if (!advice) return null;

  const { verdict, headline, reason, score, rangePosition, recentTrend, recentChangeAmount, potentialSavings, limitedHistory } =
    advice;

  const theme: {
    label: string;
    badge: string;
    colorClass: string;
    iconName: IconName;
    barColor: string;
  } =
    verdict === "buy_now"
      ? {
          label: "Best time to buy",
          badge: "BUY NOW",
          colorClass: "verdict-buy",
          iconName: "spark",
          barColor: "var(--success)"
        }
      : verdict === "fair_price"
        ? {
            label: "Fair market price",
            badge: "FAIR PRICE",
            colorClass: "verdict-fair",
            iconName: "clock",
            barColor: "var(--info)"
          }
        : {
            label: "Consider waiting",
            badge: "WAIT",
            colorClass: "verdict-wait",
            iconName: "arrowUp",
            barColor: "var(--danger)"
          };

  const Heading = headingLevel === 3 ? "h3" : "h2";

  return (
    <section className={`advice-card ${theme.colorClass}`} aria-labelledby="decision-heading">
      <div className="advice-main">
        <div className="advice-badge-row">
          <span className="advice-badge">
            <Icon name={theme.iconName} size={13} /> {theme.badge}
          </span>
          <span className="advice-score-tag">
            Deal score: <strong>{score}</strong>/100
          </span>
          {insight ? (
            <span className={`confidence-pill confidence-${insight.confidence}`}>
              {CONFIDENCE_LABELS[insight.confidence]}
            </span>
          ) : null}
        </div>

        <Heading className="advice-headline" id="decision-heading">{headline}</Heading>
        <p className="advice-reason">{reason}</p>

        <div className="advice-signals">
          <span className="advice-signal-chip">
            <span className="signal-icon">
              <Icon name={recentTrend === "falling" ? "trend" : recentTrend === "rising" ? "arrowUp" : "clock"} size={13} />
            </span>
            <span>
              {recentTrend === "falling"
                ? `Dropping recently${recentChangeAmount ? ` (~${formatMoney(recentChangeAmount, currency)})` : ""}`
                : recentTrend === "rising"
                  ? `Increased recently${recentChangeAmount ? ` (+${formatMoney(recentChangeAmount, currency)})` : ""}`
                  : "Price currently steady"}
            </span>
          </span>

          {limitedHistory ? (
            <span className="advice-signal-chip">
              <Icon name="info" size={13} />
              <span>Building history — too few observations to rank</span>
            </span>
          ) : (
            <span className="advice-signal-chip">
              <Icon name="trend" size={13} />
              <span>
                {rangePosition <= 5
                  ? "At the low end of the observed range"
                  : rangePosition <= 20
                    ? "In the bottom 20% of the observed range"
                    : rangePosition >= 80
                      ? "Near the high end of the observed range"
                      : "Within the observed price band"}
              </span>
            </span>
          )}

          {insight?.isRealDrop && insight.percentBelowUsual != null ? (
            <span className="advice-signal-chip highlight">
              <Icon name="zap" size={13} />
              <span>Real drop — {insight.percentBelowUsual}% below the usual price</span>
            </span>
          ) : null}

          {insight?.isLowestIn90Days ? (
            <span className="advice-signal-chip">
              <Icon name="check" size={13} />
              <span>Lowest in 90 days</span>
            </span>
          ) : null}

          {potentialSavings ? (
            <span className="advice-signal-chip">
              <Icon name="zap" size={13} />
              <span>{formatMoney(potentialSavings, currency)} off historical peak</span>
            </span>
          ) : null}
        </div>
      </div>

      <div className="advice-meter-col">
        <div className="advice-gauge" role="img" aria-label={`Deal score ${score} out of 100 — ${theme.label}`}>
          <div className="gauge-circle">
            <svg viewBox="0 0 36 36" className="gauge-svg" aria-hidden="true">
              <path className="gauge-bg" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
              <path
                className="gauge-progress"
                pathLength={1}
                strokeDasharray={`${Math.max(0, Math.min(100, score)) / 100} 1`}
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                style={{ stroke: theme.barColor }}
              />
            </svg>
            <div className="gauge-text">
              <span className="gauge-val">{score}</span>
              <span className="gauge-sub">/ 100</span>
            </div>
          </div>
          <span className="gauge-label">Deal rating</span>
        </div>
      </div>

      <details className="advice-disclosure">
        <summary><Icon name="info" size={14} /> How this is calculated</summary>
        <div className="advice-disclosure-body">
          <div className="advice-math-grid">
            <div className="advice-math-cell">
              <span>Usual tracked price (P75)</span>
              <strong>{insight?.usualPrice != null ? formatMoney(insight.usualPrice, currency) : "Not enough history yet"}</strong>
              <span>{insight?.usualPrice != null ? "75th percentile of genuine 90-day observations" : "Needs 5+ observations over 7+ days"}</span>
            </div>
            <div className="advice-math-cell">
              <span>Real-drop threshold</span>
              <strong>{insight?.lowThreshold != null ? formatMoney(insight.lowThreshold, currency) : "Waiting for baseline"}</strong>
              <span>{insight?.dropPercent ?? 20}% below the usual price</span>
            </div>
            <div className="advice-math-cell">
              <span>Lowest in 90 days</span>
              <strong>{insight?.lowest90d ? formatMoney(insight.lowest90d.price, currency) : "—"}</strong>
              <span>
                {insight?.lowest90d
                  ? insight.isLowestIn90Days
                    ? "Current price is at this low"
                    : `Seen ${formatShortDate(insight.lowest90d.capturedAt)}`
                  : "No genuine observations in 90 days"}
              </span>
            </div>
            <div className="advice-math-cell">
              <span>Evidence</span>
              <strong>{insight ? `${insight.sampleCount} obs · ${Math.round(insight.spanDays)}d` : "—"}</strong>
              <span>Genuine direct/proxy scans only</span>
            </div>
            {targetPrice != null ? (
              <div className="advice-math-cell">
                <span>Your target</span>
                <strong>{formatMoney(targetPrice, currency)}</strong>
                <span>Target alerts override the automatic low-price rule</span>
              </div>
            ) : null}
          </div>
          <p>
            A real drop is measured only against observed price history, with retailer MRP kept as
            context. <Link href="/how-it-works#price-math">Read the full price math</Link>.
          </p>
        </div>
      </details>
    </section>
  );
}
