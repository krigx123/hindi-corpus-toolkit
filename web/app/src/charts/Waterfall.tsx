/* A waterfall in HTML: totals are bars from zero; each removal step is a bar hanging from the running
   total, so the eye can follow where the tokens went. Labels wrap (Devanagari-safe); every value is labelled.
   One step may be the finding (marigold); everything else is context grey. */
import type { CSSProperties, ReactNode } from "react";

export type WaterfallRow =
  | { kind: "total"; key: string; label: ReactNode; sub?: ReactNode; value: number; display: string }
  | { kind: "step"; key: string; label: ReactNode; sub?: ReactNode; value: number; display: string; finding?: boolean };

export function Waterfall({ rows, ariaLabel, labelWidth = "17rem" }: { rows: WaterfallRow[]; ariaLabel: string; labelWidth?: string }) {
  const max = Math.max(...rows.filter((r) => r.kind === "total").map((r) => r.value), 1);
  let level = 0;
  const longest = Math.max(...rows.map((r) => r.display.length), 4);
  const style = { "--lw": labelWidth, "--gutter": `${(longest * 0.6 + 0.9).toFixed(2)}em` } as CSSProperties;
  return (
    <div className="hbars waterfall" style={style} role="img" aria-label={ariaLabel}>
      {rows.map((r) => {
        let from: number, to: number;
        if (r.kind === "total") { from = 0; to = r.value; level = r.value; }
        else { to = level; from = level - r.value; level = from; }
        const f = (v: number) => Math.max(0, Math.min(1, v / max));
        const cls = r.kind === "total" ? "total" : r.finding ? "finding" : "step";
        return (
          <div className={`hb-row wf-${cls}${r.kind === "step" && r.finding ? " finding" : ""}`} key={r.key}>
            <div className="hb-label">
              <span className="hb-main">{r.label}</span>
              {r.sub && <span className="hb-sub">{r.sub}</span>}
            </div>
            <div className="hb-track">
              <div className="wf-bar" style={{ "--a": f(from), "--b": f(to) } as CSSProperties} />
              <span className="hb-val" style={{ "--v": f(to) } as CSSProperties}>{r.display}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
