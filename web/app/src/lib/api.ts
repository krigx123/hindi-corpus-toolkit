/* Typed client for web/api. Every number the UI shows comes through here. */

export type Score = { accuracy: number; macro_f1: number; f1_fake?: number };
export type CoverageRow = { coverage_pct: number; types_needed: number; pct_of_vocabulary: number };
export type TT = {
  tokens: number; types: number; ttr: number; hapax: number; dis_legomena: number;
  coverage: CoverageRow[]; zipf_slope: number | null; top: [string, number][];
};
export type NoiseCat = { label: string; types: number; tokens: number; examples: [string, number][] };
export type DiffOp = { op: "equal" | "delete" | "insert"; text: string; hidden?: string[] };
export type Describe = { n: number; mean?: number; median?: number; sd?: number; p10?: number; p90?: number; p99?: number; max?: number; mode?: number };

export type AnalyzeResult = {
  summary: Record<string, number | null>;
  raw: TT; clean: TT;
  noise: Record<string, NoiseCat>;
  cleaning: Record<string, number>;
  sentence_lengths: Describe;
  sentence_length_hist: [number, number][];
  word_lengths: Record<string, Record<string, number>>;
  word_length_means: Record<string, number | null>;
  heaps: { K: number | null; beta: number | null; points: [number, number][] };
  zipf: { clean: [number, number][]; raw: [number, number][] };
  variants: [string, number][][];
  sentences: { text: string; words: number }[];
  sentences_total: number;
  paragraphs: { raw: string; clean: string; status: "kept" | "dropped_not_hindi" | "dropped_duplicate"; diff: DiffOp[] }[];
  paragraphs_total: number;
  elapsed_ms: number;
};

export type Segment = { text: string; kinds: string[]; hidden?: string[] };
export type Prob = { publisher: string; name_hi: string; name_en: string; p: number };
export type Driver = { feature: string; label: string; unit: string; value: number | null; typical: number | null; effect: number };
export type LensResult = {
  n_words: number; n_chars: number;
  segments: Segment[];
  mark_counts: Record<string, number>;
  normalised: string; diff: DiffOp[]; changed: boolean;
  features: { name: string; group: string; label: string; unit: string; value: number | null }[];
  prediction: null | { publisher: string; name_hi: string; name_en: string; probabilities: Prob[]; drivers: Driver[] };
  model_error: string | null;
  snippet_length: ({ words: number } & Score)[];
};

export type DetectOne = { label: "fake" | "real"; p_fake: number; towards_fake: { term: string; weight: number }[]; towards_real: { term: string; weight: number }[] };
export type DetectResult = {
  n_words: number; raw: DetectOne; normalised: DetectOne; normalised_text: string;
  model: { name: string; trained_on: string; test: Score | null };
};

export type Sample = { id: string; title: string; description: string; presegmented: boolean };
export type Article = { id: string; source: "test" | "web"; title: string; headline: string; words: number; text: string; publisher: string | null; name_en?: string; name_hi?: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
export type Results = {
  phase2: Record<string, Json>;
  phase1: Json | null;
  models: { publisher: boolean; fakenews: boolean; error: string | null; card: Json | null };
  repo_url: string;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function handle<T>(r: Response): Promise<T> {
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`;
    try {
      const j = await r.json();
      msg = typeof j.detail === "string" ? j.detail : j.model_error ?? msg;
    } catch { /* not JSON */ }
    throw new ApiError(r.status, msg);
  }
  return r.json() as Promise<T>;
}

export async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  try {
    return await handle<T>(await fetch(url, { signal }));
  } catch (e) {
    if (e instanceof TypeError) throw new ApiError(0, "Cannot reach the API. Is it running? Start everything with: python web/dev.py");
    throw e;
  }
}

export async function postJSON<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  try {
    return await handle<T>(await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
    }));
  } catch (e) {
    if (e instanceof TypeError) throw new ApiError(0, "Cannot reach the API. Is it running? Start everything with: python web/dev.py");
    throw e;
  }
}

export async function postBlob(url: string, body: unknown): Promise<Blob> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new ApiError(r.status, `Export failed (${r.status})`);
  return r.blob();
}
