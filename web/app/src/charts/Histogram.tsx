/* Vertical histogram in SVG; bars start at zero; values labelled when there is room, all in the table. */
import { useId } from "react";
import { useWidth } from "./useWidth";

type Props = {
  bins: { label: string; value: number }[];
  yFormat: (v: number) => string;
  xLabel: string;
  yLabel: string;
  height?: number;
  finding?: boolean;
  ariaLabel: string;
  mark?: { index: number; label: string } | null;
};


export function Histogram({ bins, yFormat, xLabel, yLabel, height = 260, finding = true, ariaLabel, mark }: Props) {
  const id = useId();
  const [box, W] = useWidth<HTMLDivElement>(680);
  const M = { l: 70, r: 12, t: 22, b: 50 };
  const H = height;
  const max = Math.max(...bins.map((b) => b.value), 1);
  const nice = niceMax(max);
  const bw = (W - M.l - M.r) / Math.max(bins.length, 1);
  const sy = (v: number) => H - M.b - (v / nice) * (H - M.t - M.b);
  const ticks = [0, nice / 2, nice];
  const every = Math.ceil(bins.length / Math.max(4, Math.floor((W - 80) / 40)));
  const labelVals = bins.length <= Math.floor((W - 80) / 40);   // 12px labels need about 40px per bin
  return (
    <div ref={box} className="chart-box">
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-labelledby={`${id}-t`}>
      <title id={`${id}-t`}>{ariaLabel}</title>
      <g className="grid">{ticks.map((v) => <line key={v} x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} />)}</g>
      <g className="axis">
        {ticks.map((v) => <text key={v} x={M.l - 8} y={sy(v)} dy="0.35em" textAnchor="end" className="num">{yFormat(v)}</text>)}
        <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle">{xLabel}</text>
        <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
      </g>
      {bins.map((b, i) => (
        <g key={b.label}>
          <rect className={`bar${finding ? " finding" : ""}`} x={M.l + i * bw + 1} width={Math.max(bw - 2, 1)} y={sy(b.value)} height={H - M.b - sy(b.value)} />
          {labelVals && b.value > 0 && (
            <text className="val" x={M.l + i * bw + bw / 2} y={sy(b.value) - 5} textAnchor="middle" fontSize={12}>{yFormat(b.value)}</text>
          )}
          {i % every === 0 && <text x={M.l + i * bw + bw / 2} y={H - M.b + 18} textAnchor="middle" className="num">{b.label}</text>}
        </g>
      ))}
      <line className="baseline" x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} />
      {mark && (
        <g>
          <line className="ref" x1={M.l + (mark.index + 0.5) * bw} x2={M.l + (mark.index + 0.5) * bw} y1={M.t - 6} y2={H - M.b} />
          <text className="ref-label" x={M.l + (mark.index + 0.5) * bw + 6} y={M.t - 8}>{mark.label}</text>
        </g>
      )}
    </svg>
    </div>
  );
}

export function niceMax(v: number) {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * e >= v) return m * e;
  return 10 * e;
}
