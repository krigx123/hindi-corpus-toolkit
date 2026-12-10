/* Number formatting. Percentages are computed from the stored fractions, never typed in. */
const nf = new Intl.NumberFormat("en-IN");
const nfEn = new Intl.NumberFormat("en-US");

export const int = (n: number | null | undefined) => (n == null ? "–" : nfEn.format(Math.round(n)));
export const intIN = (n: number | null | undefined) => (n == null ? "–" : nf.format(Math.round(n)));

/** 0.9432 -> "94.3%"; rounding half away from zero on the 3rd decimal of the fraction. */
export function pct(x: number | null | undefined, digits = 1) {
  if (x == null || !Number.isFinite(x)) return "–";
  const f = 10 ** (digits + 2);
  const v = Math.round((x + Number.EPSILON) * f) / 10 ** digits;
  return `${v.toFixed(digits)}%`;
}

export function dec(x: number | null | undefined, digits = 2) {
  if (x == null || !Number.isFinite(x)) return "–";
  return x.toFixed(digits);
}

/** 18389223 -> "18.4 M"; 228252 -> "228 k" */
export function compact(n: number | null | undefined) {
  if (n == null) return "–";
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.0+$/, "")} M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)} k`;
  return int(n);
}

export function signed(x: number, digits = 1) {
  const s = x.toFixed(digits);
  return x > 0 ? `+${s}` : s.replace("-", "−");
}

/** Probabilities: never claim certainty. 0.99997 -> "> 99.9%", 0.00002 -> "< 0.1%". */
export function prob(p: number) {
  if (p >= 0.9995) return "> 99.9%";
  if (p > 0 && p < 0.0005) return "< 0.1%";
  if (p === 0) return "0%";
  return pct(p);
}
