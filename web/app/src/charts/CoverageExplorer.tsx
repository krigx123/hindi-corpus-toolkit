/* Coverage curve you can drag along: x = the N most frequent words (log scale), y = share of all running
   words they cover. Clean words are the finding (marigold), raw whitespace tokens context (grey, dashed).
   Pointer drag, touch, and a keyboard slider (arrows, Page Up/Down, Home/End) all move the same cursor. */
import { useRef } from "react";
import { useWidth } from "./useWidth";

type Curve = [number, number][];   // [rank, cumulative %]

export function coverageAt(curve: Curve, n: number): number {
  if (!curve.length) return 0;
  if (n <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [r1, c1] = curve[i];
    if (n <= r1) {
      const [r0, c0] = curve[i - 1];
      const t = (Math.log(n) - Math.log(r0)) / (Math.log(r1) - Math.log(r0) || 1);
      return c0 + t * (c1 - c0);
    }
  }
  return curve[curve.length - 1][1];
}

export function CoverageExplorer({ clean, raw, n, onChange, label, height = 340 }: {
  clean: Curve; raw: Curve; n: number; onChange: (n: number) => void; label: (n: number) => string; height?: number;
}) {
  const [box, W] = useWidth<HTMLDivElement>(760);
  const svg = useRef<SVGSVGElement>(null);
  const max = clean.at(-1)?.[0] ?? 10;                       // the clean vocabulary: the cursor walks the clean curve
  const xmax = Math.max(max, raw.at(-1)?.[0] ?? 10);          // the axis also fits the longer raw curve
  const narrow = W < 520;
  const M = { l: narrow ? 46 : 58, r: 18, t: 16, b: 50 };
  const H = height;
  const lx = (v: number) => Math.log10(Math.max(1, v));
  const sx = (v: number) => M.l + (lx(v) / lx(xmax)) * (W - M.l - M.r);
  const sy = (pctv: number) => H - M.b - (pctv / 100) * (H - M.t - M.b);
  const inv = (px: number) => Math.round(10 ** (((px - M.l) / (W - M.l - M.r)) * lx(xmax)));
  const path = (c: Curve) => c.map(([r, v], i) => `${i ? "L" : "M"}${sx(r).toFixed(1)},${sy(v).toFixed(1)}`).join("");
  const clamp = (v: number) => Math.max(1, Math.min(max, Math.round(v)));
  const ticks = [1, 10, 100, 1000, 10000, 100000].filter((t) => t <= xmax);
  const yv = coverageAt(clean, n);
  const x = sx(n), y = sy(yv);
  const move = (e: React.PointerEvent) => {
    const r = svg.current?.getBoundingClientRect();
    if (r) onChange(clamp(inv(e.clientX - r.left)));
  };
  const key = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowRight: 1.12, ArrowUp: 1.12, ArrowLeft: 1 / 1.12, ArrowDown: 1 / 1.12, PageUp: 2, PageDown: 0.5 };
    if (e.key in step) {
      e.preventDefault();
      const f = step[e.key];
      // always move by at least one word: up takes the larger of n+1 and n*f, down the smaller of n-1 and n*f
      onChange(clamp(f > 1 ? Math.max(n + 1, n * f) : Math.min(n - 1, n * f)));
    }
    else if (e.key === "Home") { e.preventDefault(); onChange(1); }
    else if (e.key === "End") { e.preventDefault(); onChange(max); }
  };
  const right = x > W * 0.62;
  return (
    <div ref={box} className="chart-box">
      <svg ref={svg} width={W} height={H} className="chart coverage-explorer" style={{ touchAction: "none" }}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); move(e); }}
        onPointerMove={(e) => { if (e.buttons) move(e); }}
        role="group" aria-label="Coverage curve of the corpus: share of running words covered by the N most frequent words, clean against raw">
        <g aria-hidden="true">
          {[0, 25, 50, 75, 90, 100].map((v) => (
            <g key={v}>
              <line className={v === 90 ? "grid ref" : "grid"} x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} strokeDasharray={v === 90 ? "4 4" : undefined} />
              <text x={M.l - 8} y={sy(v) + 4} textAnchor="end" className="num">{v}%</text>
            </g>
          ))}
          {ticks.map((t) => <text key={t} x={sx(t)} y={H - M.b + 18} textAnchor="middle" className="num">{t >= 1000 ? `${t / 1000}k` : t}</text>)}
          <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" className="axis-label">most frequent words (log scale)</text>
          <path className="line" d={path(raw)} strokeDasharray="6 4" />
          <path className="line finding" d={path(clean)} />
          <line className="cursor-line" x1={x} x2={x} y1={M.t} y2={H - M.b} />
          <line className="cursor-line" x1={M.l} x2={x} y1={y} y2={y} strokeDasharray="2 3" />
          <text x={right ? x - 10 : x + 10} y={Math.max(M.t + 14, y - 12)} textAnchor={right ? "end" : "start"} className="val halo finding">{label(n)}</text>
        </g>
        <circle className="cursor-dot" cx={x} cy={y} r={9} tabIndex={0} role="slider" aria-label="Number of most frequent words"
          aria-valuemin={1} aria-valuemax={max} aria-valuenow={n} aria-valuetext={label(n)} onKeyDown={key} />
      </svg>
    </div>
  );
}
