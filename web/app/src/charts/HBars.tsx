/* Horizontal bars in HTML: labels wrap (Devanagari-safe), bars start at zero, every value is labelled.
   One accent for the finding, grey for context; reference lines are dashed (state by line form, not hue). */
import type { CSSProperties, ReactNode } from "react";

export type HBarRow = { key: string; label: ReactNode; sub?: ReactNode; value: number; finding?: boolean; display?: string };

type Props = {
  rows: HBarRow[];
  max?: number;
  format: (v: number) => string;
  refs?: { value: number; label: string }[];
  ticks?: number[];
  tickFormat?: (v: number) => string;
  labelWidth?: string;
  ariaLabel: string;
};

export function HBars({ rows, max, format, refs = [], ticks, tickFormat, labelWidth = "13rem", ariaLabel }: Props) {
  const m = max ?? Math.max(...rows.map((r) => r.value), 1e-9);
  const f = (v: number) => Math.max(0, Math.min(1, v / m));
  const style = { "--lw": labelWidth } as CSSProperties;
  return (
    <div className={`hbars${refs.length ? " has-refs" : ""}`} style={style} role="img" aria-label={ariaLabel}>
      {rows.map((r) => (
        <div className={`hb-row${r.finding ? " finding" : ""}`} key={r.key}>
          <div className="hb-label">
            <span className="hb-main">{r.label}</span>
            {r.sub && <span className="hb-sub">{r.sub}</span>}
          </div>
          <div className="hb-track">
            <div className="hb-bar" style={{ "--v": f(r.value) } as CSSProperties} />
            <span className="hb-val" style={{ "--v": f(r.value) } as CSSProperties}>{r.display ?? format(r.value)}</span>
          </div>
        </div>
      ))}
      {(refs.length > 0 || ticks) && (
        <div className="hb-overlay" aria-hidden="true">
          {refs.map((r) => (
            <div className="hb-ref" key={r.label} style={{ "--v": f(r.value) } as CSSProperties}>
              <span>{r.label}</span>
            </div>
          ))}
        </div>
      )}
      {ticks && (
        <div className="hb-axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ "--v": f(t) } as CSSProperties}>{(tickFormat ?? format)(t)}</span>
          ))}
        </div>
      )}
    </div>
  );
}
