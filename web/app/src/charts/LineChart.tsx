/* SVG line chart with linear or log axes. One accent series (the finding), grey for context,
   dashed reference lines, optional point labels and a vertical marker. */
import { useId } from "react";
import { useWidth } from "./useWidth";

export type Series = { name: string; points: [number, number][]; finding?: boolean; labelPoints?: boolean; labelAt?: number[]; dashed?: boolean; labelLast?: boolean };
type Scale = "linear" | "log";
type Props = {
  series: Series[];
  x: { scale: Scale; domain?: [number, number]; ticks: number[]; format: (v: number) => string; label: string };
  y: { scale: Scale; domain?: [number, number]; ticks: number[]; format: (v: number) => string; label: string };
  refs?: { y: number; label: string }[];
  marker?: { x: number; label: string } | null;
  pointFormat?: (v: number) => string;
  height?: number;
  width?: number;
  ariaLabel: string;
};

export function LineChart({ series, x, y, refs = [], marker, pointFormat, height = 300, width = 680, ariaLabel }: Props) {
  const id = useId();
  const [box, measured] = useWidth<HTMLDivElement>(width);
  const W = measured;
  const narrow = W < 480;
  const M = { l: y.label ? 68 : 44, r: 20, t: 18, b: x.label ? 52 : 30 };
  const xticks = narrow && x.ticks.length > 5 ? x.ticks.filter((_, i) => i % 2 === 0 || i === x.ticks.length - 1) : x.ticks;
  const H = height;
  const all = series.flatMap((s) => s.points);
  const ext = (i: 0 | 1, scale: Scale): [number, number] => {
    const vals = all.map((p) => p[i]).filter((v) => (scale === "log" ? v > 0 : Number.isFinite(v)));
    return [Math.min(...vals), Math.max(...vals)];
  };
  const xd = x.domain ?? ext(0, x.scale);
  const yd = y.domain ?? ext(1, y.scale);
  const t = (scale: Scale, v: number) => (scale === "log" ? Math.log10(Math.max(v, 1e-12)) : v);
  const sx = (v: number) => M.l + ((t(x.scale, v) - t(x.scale, xd[0])) / (t(x.scale, xd[1]) - t(x.scale, xd[0]) || 1)) * (W - M.l - M.r);
  const sy = (v: number) => H - M.b - ((t(y.scale, v) - t(y.scale, yd[0])) / (t(y.scale, yd[1]) - t(y.scale, yd[0]) || 1)) * (H - M.t - M.b);
  const path = (pts: [number, number][]) =>
    pts.filter((p) => (x.scale !== "log" || p[0] > 0) && (y.scale !== "log" || p[1] > 0))
      .map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join("");
  const ordered = [...series].sort((a, b) => Number(!!a.finding) - Number(!!b.finding));
  return (
    <div ref={box} className="chart-box">
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-labelledby={`${id}-t`}>
      <title id={`${id}-t`}>{ariaLabel}</title>
      <g className="grid">
        {y.ticks.map((v) => <line key={v} x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} />)}
      </g>
      <g className="axis">
        <path d={`M${M.l},${M.t}V${H - M.b}H${W - M.r}`} fill="none" />
        {y.ticks.map((v) => (
          <text key={v} x={M.l - 8} y={sy(v)} dy="0.35em" textAnchor="end" className="num">{y.format(v)}</text>
        ))}
        {xticks.map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={H - M.b} y2={H - M.b + 5} />
            <text x={sx(v)} y={H - M.b + 20} textAnchor="middle" className="num">{x.format(v)}</text>
          </g>
        ))}
        <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle">{x.label}</text>
        <text transform={`translate(14 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{y.label}</text>
      </g>
      {refs.map((r) => (
        <g key={r.label}>
          <line className="ref" x1={M.l} x2={W - M.r} y1={sy(r.y)} y2={sy(r.y)} />
          <text className="ref-label" x={W - M.r} y={sy(r.y) - 6} textAnchor="end">{r.label}</text>
        </g>
      ))}
      {marker && (
        <g>
          <line className="marker" x1={sx(marker.x)} x2={sx(marker.x)} y1={M.t} y2={H - M.b} strokeDasharray="2 3" />
          <text x={sx(marker.x) + (sx(marker.x) > W * 0.7 ? -6 : 6)} y={H - M.b - 8} textAnchor={sx(marker.x) > W * 0.7 ? "end" : "start"} className="lab halo">{marker.label}</text>
        </g>
      )}
      {ordered.map((s) => (
        <g key={s.name}>
          <path className={`line${s.finding ? " finding" : ""}`} d={path(s.points)} strokeDasharray={s.dashed ? "6 4" : undefined} />
          {s.labelPoints && s.points.map((p) => (
            <g key={p[0]}>
              <circle className={`dot${s.finding ? " finding" : ""}`} cx={sx(p[0])} cy={sy(p[1])} r={4} />
              {pointFormat && (!s.labelAt || s.labelAt.includes(p[0])) && <text className="val" x={sx(p[0])} y={sy(p[1]) - 10} textAnchor="middle">{pointFormat(p[1])}</text>}
            </g>
          ))}
          {s.labelLast && !s.labelPoints && s.points.length > 0 && (() => {
            const p = s.points[s.points.length - 1];
            const x = sx(p[0]), y = sy(p[1]);
            const below = y < M.t + 24;           // near the top: put the label under the point, left of it
            return (
              <g>
                <circle className={`dot${s.finding ? " finding" : ""}`} cx={x} cy={y} r={4.5} />
                {pointFormat && <text className={`val halo${s.finding ? " finding" : ""}`} x={x - 8} y={below ? y + 20 : y - 10} textAnchor="end">{pointFormat(p[1])}</text>}
              </g>
            );
          })()}
        </g>
      ))}
    </svg>
    </div>
  );
}
