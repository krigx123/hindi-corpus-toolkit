/* Number formatting. Percentages are computed from the stored fractions, never typed in. */
const nf = new Intl.NumberFormat("en-IN");
const nfEn = new Intl.NumberFormat("en-US");

export const int = (n: number | null | undefined) => (n == null ? "–" : nfEn.format(Math.round(n)));
export const intIN = (n: number | null | undefined) => (n == null ? "–" : nf.format(Math.round(n)));

/** 0.9432 -> "94.3%". Rounds the stored double exactly like Python's round() in the paper scripts
 *  (0.9205 is stored as 0.92049999..., so it prints 92.0%, as the README reports). */
export function pct(x: number | null | undefined, digits = 1) {
  if (x == null || !Number.isFinite(x)) return "–";
  return `${exactPct(x, digits)}%`;
}

function exactPct(x: number, digits: number) {
  // toFixed works on the exact binary value of x; shift the decimal point by string to avoid x*100 rounding error
  const neg = x < 0;
  const s = Math.abs(x).toFixed(digits + 2);
  const [i, f] = s.split(".");
  const whole = String(Number(i + f.slice(0, 2)));
  const out = digits > 0 ? `${whole}.${f.slice(2)}` : whole;
  return neg && Number(out) !== 0 ? `−${out}` : out;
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
  if (p < 0.0005) return "< 0.1%";   // the API rounds to 4 places, so 0 means "below 0.005%", not impossible
  return pct(p);
}

/** Shorten Devanagari text at a word boundary, never inside an akshara (conjunct, matra or joiner). */
export function shortenWords(s: string, max = 60) {
  if (s.length <= max) return s;
  const words = s.split(/\s+/);
  let out = "";
  for (const w of words) {
    if ((out ? out.length + 1 : 0) + w.length > max - 1) break;
    out = out ? `${out} ${w}` : w;
  }
  return `${out || words[0]} …`;
}
