import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HBars } from "../charts/HBars";
import { LineChart } from "../charts/LineChart";
import { DiffText, MarkedText } from "../components/MarkedText";
import { ErrorNote, Figure, PageHead, Segmented, Skeleton } from "../components/ui";
import { getJSON, postJSON, type Article, type LensResult } from "../lib/api";
import { CONVENTIONS, GROUP_LABEL } from "../lib/conventions";
import { dec, int, pct, prob, shortenWords } from "../lib/format";

const pts = (v: number) => `${(v * 100).toFixed(1)} pts`;
import { useDebounced } from "../lib/useDebounced";

export const TEST_WORDS = "फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्‍ट";
const MIN_WORDS = 25;           // below this the paper's model is barely above chance (see snippet_length)
const REPLAY_STEPS = [5, 10, 15, 20, 25, 35, 50, 75, 100, 150, 200, 300, 400];

type Hist = { words: number; p: number; publisher: string };

/** The first n Devanagari words of a text, cut the same way as 11_fingerprint.py (first_n_words). */
function firstNWords(t: string, n: number) {
  const re = /[ऀ-ॣॱ-ॿ]+/g;
  let m: RegExpExecArray | null; let k = 0; let end = t.length;
  while ((m = re.exec(t))) { k++; if (k === n) { end = m.index + m[0].length + 1; break; } }
  return k < n ? t : t.slice(0, end);
}

export default function Lens() {
  const [text, setText] = useState("");
  const touched = useRef(false);   // the reader typed or chose something before the samples arrived
  const [articles, setArticles] = useState<Article[]>([]);
  const [articleId, setArticleId] = useState<string>("");
  const [res, setRes] = useState<LensResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"marks" | "diff">("marks");
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [hist, setHist] = useState<Hist[]>([]);
  const [replaying, setReplaying] = useState(false);
  const lastText = useRef("");
  const replayStop = useRef(false);
  const debounced = useDebounced(text, 280);

  useEffect(() => {
    getJSON<Article[]>("/api/samples-articles").then((a) => {
      setArticles(a);
      // preload the first article only if the reader has not started typing meanwhile
      if (a.length && !touched.current) { setText(a[0].text); setArticleId(String(a[0].id)); }
    }).catch(setError);
  }, []);

  const record = useCallback((t: string, r: LensResult) => {
    const continues = t.startsWith(lastText.current.slice(0, Math.max(0, lastText.current.length - 2)));
    lastText.current = t;
    const p = r.prediction;
    if (!p) return;
    const point = { words: r.n_words, p: p.probabilities[0].p, publisher: p.publisher };
    setHist((h) => {
      const base = continues ? h.filter((x) => x.words !== r.n_words) : [];
      return [...base, point].sort((a, b) => a.words - b.words).slice(-60);
    });
  }, []);

  useEffect(() => {
    if (replaying) return;
    if (!debounced.trim()) { setRes(null); setError(null); return; }
    const ac = new AbortController();
    setLoading(true);
    postJSON<LensResult>("/api/orthography", { text: debounced }, ac.signal)
      .then((r) => { setRes(r); setError(null); record(debounced, r); })
      .catch((e) => { if (!ac.signal.aborted) setError(e); })
      .finally(() => { if (!ac.signal.aborted) setLoading(false); });
    return () => ac.abort();
  }, [debounced, record, replaying]);

  async function replay() {
    const full = text;
    const total = res?.n_words ?? 0;
    const steps = [...REPLAY_STEPS.filter((s) => s < total), total];
    setReplaying(true); replayStop.current = false; setHist([]); lastText.current = "";
    for (const n of steps) {
      if (replayStop.current) break;
      const part = firstNWords(full, n);
      try {
        const r = await postJSON<LensResult>("/api/orthography", { text: part });
        setRes(r); record(part, r);
      } catch (e) { setError(e); break; }
      await new Promise((ok) => setTimeout(ok, 380));
    }
    setReplaying(false);
    lastText.current = full;
  }

  const pick = (id: string) => {
    setArticleId(id);
    const a = articles.find((x) => String(x.id) === id);
    if (a) { setText(a.text); setHist([]); lastText.current = ""; }
  };

  const stale = loading || replaying || debounced !== text;
  return (
    <div className="page">
      <PageHead hi="वर्तनी लेंस — लिखावट से न्यूज़रूम की पहचान" title="Orthography lens"
        lede={<>Paste Hindi news and see <em>how</em> it is written. From those spelling and punctuation conventions alone, the Phase 2 model guesses which newsroom wrote it.</>} />

      <div className="grid-lens">
        <div className="stack">
          <section className="panel" aria-labelledby="lens-input-h">
            <h2 id="lens-input-h" className="panel-title">Text</h2>
            <div className="row" style={{ marginBottom: "var(--s3)" }}>
              <div className="field" style={{ flex: "1 1 16rem" }}>
                <label htmlFor="lens-sample">Sample article (raw web news, from data/)</label>
                <select id="lens-sample" value={articleId} onChange={(e) => pick(e.target.value)}>
                  <option value="" disabled>Choose an article…</option>
                  {articles.map((a) => <option key={a.id} value={a.id}>{shortenWords(a.title, 70)} ({a.words} words)</option>)}
                </select>
              </div>
              <div className="row" style={{ alignSelf: "end" }}>
                <button className="btn" type="button" onClick={() => { touched.current = true; setText(TEST_WORDS); setArticleId(""); setHist([]); }}>Test words</button>
                <button className="btn" type="button" onClick={() => { setText(""); setArticleId(""); setHist([]); lastText.current = ""; }}>Clear</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="lens-text">Hindi news text <span className="muted">(paste or type; the view updates as you type)</span></label>
              <textarea id="lens-text" lang="hi" rows={3} style={{ minHeight: "6.5rem" }} value={text} spellCheck={false}
                onChange={(e) => { touched.current = true; setText(e.target.value); setArticleId(""); }} placeholder="यहाँ हिन्दी समाचार का पाठ चिपकाएँ…" />
            </div>
            <p className="small muted" style={{ marginTop: "var(--s2)" }} aria-live="polite">
              {res ? <>{int(res.n_words)} words · {int(res.n_chars)} characters{loading ? " · updating…" : ""}</> : text.trim() ? "Reading…" : "Waiting for text."}
            </p>
          </section>

          {error != null && <ErrorNote error={error} title="The lens could not read this text" />}

          <section aria-labelledby="reading-h">
            <div className="section-head" style={{ marginBottom: "var(--s3)" }}>
              <h2 id="reading-h" style={{ fontSize: "var(--t-lg)" }}>{view === "marks" ? "The text, with its conventions marked" : "What normalisation changes"}</h2>
              <Segmented label="Show" hideLabel value={view} onChange={setView}
                options={[{ value: "marks", label: "Conventions" }, { value: "diff", label: "Normalise" }]} />
            </div>
            {res ? (
              <div className={`reading${stale ? " is-stale" : ""}`} lang="hi" tabIndex={0} aria-label="Text with orthographic conventions marked">
                {view === "marks" ? <MarkedText segments={res.segments} spotlight={spotlight} /> : <DiffText ops={res.diff} />}
              </div>
            ) : !text.trim() ? (
              <div className="reading muted">Paste a Hindi news article above, or choose a sample. Try the test words: <button className="chip" type="button" lang="hi" onClick={() => setText(TEST_WORDS)}>{TEST_WORDS}</button></div>
            ) : <Skeleton h="14rem" />}
            {res && view === "diff" && (
              <p className="small muted" style={{ marginTop: "var(--s2)" }}>
                {res.changed ? <>Struck through: written by this publisher, removed by <code>normalize_orthography()</code>. Underlined: what it writes instead. Nothing is deleted from view.</> : "Normalisation changes nothing in this text."}
              </p>
            )}
          </section>

        </div>

        <aside className="stack sticky" aria-label="Predicted publisher">
          <Prediction res={res} stale={stale} />
          {res?.prediction && (
            <Firming res={res} hist={hist} replaying={replaying}
              onReplay={() => (replaying ? (replayStop.current = true) : replay())} canReplay={(res?.n_words ?? 0) > 10} />
          )}
        </aside>
      </div>

      {res && <Legend counts={res.mark_counts} spotlight={spotlight} setSpotlight={setSpotlight} />}
      {res?.prediction && res.prediction.drivers.length > 0 && <Drivers res={res} />}
      {res && <FeatureTable res={res} />}
    </div>
  );
}

function Prediction({ res, stale }: { res: LensResult | null; stale: boolean }) {
  if (!res) return <div className="plate is-empty"><div className="plate-en">Predicted publisher</div><p className="small">appears here</p></div>;
  if (!res.prediction) {
    return <ErrorNote title="Publisher model not available" error={res.model_error ?? "Model missing."} />;
  }
  const p = res.prediction;
  const top = p.probabilities[0];
  const tentative = res.n_words < MIN_WORDS;
  return (
    <section className="panel" aria-labelledby="pred-h" style={{ opacity: stale ? 0.75 : 1, transition: "opacity 150ms ease-out" }}>
      <h2 id="pred-h" className="panel-title">Predicted publisher, from orthography alone</h2>
      <div className={`plate${tentative ? " is-tentative" : ""}`} aria-live="polite">
        <div className="plate-hi" lang="hi">{p.name_hi}</div>
        <div className="plate-en">{p.name_en}</div>
        <div className="plate-meta"><span>probability</span><strong>{prob(top.p)}</strong></div>
      </div>
      {tentative && <p className="small" style={{ marginTop: "var(--s2)" }}>Only {res.n_words} words: too little text for a reliable guess. Keep adding text.</p>}
      <div className="pbars" style={{ marginTop: "var(--s4)" }} role="list" aria-label="Probability for each publisher">
        {p.probabilities.map((q, i) => (
          <div className={`pbar${i === 0 ? " top" : ""}`} key={q.publisher} role="listitem">
            <span className="who">{q.name_en}<span className="who-hi" lang="hi">{q.name_hi}</span></span>
            <span className="track" aria-hidden="true"><span className="fill" style={{ width: `${q.p * 100}%` }} /></span>
            <span className="pct">{prob(q.p)}</span>
          </div>
        ))}
      </div>
      <p className="xs muted" style={{ marginTop: "var(--s3)" }}>Gradient-boosting model on the 35 features, trained on the Phase 2 publisher split. Publisher names and URLs are removed before the features are counted.</p>
    </section>
  );
}

function Firming({ res, hist, replaying, onReplay, canReplay }: { res: LensResult; hist: Hist[]; replaying: boolean; onReplay: () => void; canReplay: boolean }) {
  const paper = res.snippet_length.map((s) => [s.words, s.accuracy] as [number, number]);
  const x = Math.min(Math.max(res.n_words, 5), 1000);
  const reach = res.snippet_length.filter((s) => s.words <= res.n_words).at(-1);
  const h100 = res.snippet_length.find((s) => s.words === 100);
  const mine = hist.filter((h) => h.words >= 5).map((h) => [Math.min(h.words, 1000), h.p] as [number, number]);
  return (
    <section className="panel" aria-labelledby="firm-h">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--s2)" }}>
        <h2 id="firm-h" className="panel-title" style={{ margin: 0 }}>How sure, as the text grows</h2>
        <button className="btn small" type="button" onClick={onReplay} disabled={!canReplay && !replaying}>
          {replaying ? "Stop" : "Replay word by word"}
        </button>
      </div>
      <p className="xs" style={{ fontWeight: 600 }} aria-live="polite">
        {int(res.n_words)} words read
        {reach ? <> · the paper's model was right {pct(reach.accuracy)} of the time on test articles cut to {reach.words} words</> : <> · under {res.snippet_length[0]?.words ?? 10} words the paper measured nothing</>}
      </p>
      <LineChart
        height={300} width={400}
        ariaLabel={`Paper: accuracy by words seen${h100 ? `, ${pct(h100.accuracy)} at 100 words` : ""}. This text: probability of the leading publisher, ${pct(res.prediction!.probabilities[0].p)} at ${res.n_words} words.`}
        series={[
          { name: "paper accuracy", points: paper, labelPoints: true, dashed: true },
          ...(mine.length ? [{ name: "this text", points: mine, finding: true, labelPoints: mine.length < 3 }] : []),
        ]}
        x={{ scale: "log", domain: [5, 1000], ticks: [10, 25, 100, 400], format: (v) => String(v), label: "words read" }}
        y={{ scale: "linear", domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => `${Math.round(v * 100)}%`, label: "" }}
        refs={[{ y: 1 / 6, label: "chance" }]}
        marker={{ x, label: `${res.n_words} words` }}
        pointFormat={(v) => `${Math.round(v * 100)}%`}
      />
      <div className="legend-inline">
        <span className="key"><span className="sw finding" />this text: probability of the leading publisher</span>
        <span className="key"><span className="sw context" />paper: accuracy at N words (dashed)</span>
      </div>
      <details style={{ marginTop: "var(--s2)" }}>
        <summary className="small">Show the numbers as a table</summary>
        <div className="table-wrap" style={{ marginTop: "var(--s2)" }}>
          <table className="timetable">
            <thead><tr><th className="n">Words</th><th className="n">Paper accuracy</th><th className="n">Macro-F1</th></tr></thead>
            <tbody>{res.snippet_length.map((s) => <tr key={s.words}><td className="n">{s.words}</td><td className="n">{pct(s.accuracy)}</td><td className="n">{pct(s.macro_f1)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Legend({ counts, spotlight, setSpotlight }: { counts: Record<string, number>; spotlight: string | null; setSpotlight: (k: string | null) => void }) {
  return (
    <section className="section" aria-labelledby="legend-h">
      <div className="section-head" style={{ marginBottom: "var(--s2)" }}>
        <h2 id="legend-h">Legend: the conventions the lens marks</h2>
        <p className="small" style={{ margin: 0 }}>Select a row to show only that convention in the text.</p>
      </div>
      <div className="table-wrap">
        <table className="timetable legend-table">
          <thead><tr><th>Mark</th><th>Convention</th><th className="n">In this text</th></tr></thead>
          <tbody>
            {CONVENTIONS.map((c) => (
              <tr key={c.kind} className={spotlight === c.kind ? "is-finding" : undefined}>
                <td className="hi"><span className={`sw-mark mk mk-${c.kind}`} lang="hi">{c.example}</span></td>
                <td>
                  <button type="button" className="linklike" aria-pressed={spotlight === c.kind} onClick={() => setSpotlight(spotlight === c.kind ? null : c.kind)}>
                    {c.label}
                  </button>
                  <div className="small muted">{c.rule}</div>
                  <div className="xs" style={{ marginTop: 2 }}>Normalised to: {c.normalisesTo}</div>
                </td>
                <td className="n">{int(counts[c.kind] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Drivers({ res }: { res: LensResult }) {
  const p = res.prediction!;
  return (
    <section className="section" aria-labelledby="drivers-h">
      <Figure title={<span id="drivers-h">What drove the guess</span>}
        caption={<>For each feature: how many percentage points the probability of <strong>{p.name_en}</strong> if this text had the typical value of that feature (the training median) instead of its own. The bigger the drop, the more that feature drove the guess. When the model is very sure, no single feature moves it much: the guess rests on several conventions at once.</>}
        table={
          <div className="table-wrap">
            <table className="timetable">
              <thead><tr><th>Feature</th><th className="n">This text</th><th className="n">Typical</th><th>Unit</th><th className="n">Drop (percentage points)</th></tr></thead>
              <tbody>{p.drivers.map((d) => (
                <tr key={d.feature}><th scope="row">{d.label}</th><td className="n">{dec(d.value)}</td><td className="n">{dec(d.typical)}</td><td>{d.unit}</td><td className="n">−{pts(d.effect)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        }>
        <HBars ariaLabel={`Features that drove the prediction of ${p.name_en}`} format={(v) => `−${pts(v)}`} labelWidth="18rem"
          rows={p.drivers.map((d, i) => ({
            key: d.feature, finding: i === 0, value: d.effect, label: d.label,
            sub: <>this text {dec(d.value)} · typical {dec(d.typical)} <span className="muted">({d.unit})</span></>,
          }))} />
      </Figure>
    </section>
  );
}

function FeatureTable({ res }: { res: LensResult }) {
  const groups = useMemo(() => {
    const g: Record<string, LensResult["features"]> = {};
    res.features.forEach((f) => { (g[f.group] ??= []).push(f); });
    return g;
  }, [res.features]);
  return (
    <section className="section" aria-labelledby="feat-h">
      <div className="section-head">
        <div>
          <h2 id="feat-h">All 35 features of this text</h2>
          <p>Every feature counts <em>how</em> the text is written, never which words it uses. Rates are per 1,000 Devanagari letters; shares are between two spellings. “Absent” means the text never has the choice (for example, no ज or ज़ at all).</p>
        </div>
      </div>
      <details className="figure">
        <summary>Show the feature table</summary>
        <div className="table-wrap" style={{ marginTop: "var(--s3)" }}>
          <table className="timetable">
            <thead><tr><th>Group</th><th>Feature</th><th>Unit</th><th className="n">Value</th></tr></thead>
            <tbody>
              {Object.entries(groups).map(([g, fs]) => fs.map((f, i) => (
                <tr key={f.name}>
                  {i === 0 && <th scope="rowgroup" rowSpan={fs.length}>{GROUP_LABEL[g] ?? g}</th>}
                  <td>{f.label} <span className="xs muted">{f.name}</span></td>
                  <td className="small muted">{f.unit}</td>
                  <td className="n">{f.value == null ? <span className="muted">absent</span> : dec(f.value, f.unit.startsWith("share") ? 3 : 1)}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="small" style={{ marginTop: "var(--s4)" }}>
        How well does this work across the whole test set? See <Link to="/audit">the shortcut audit</Link> and <Link to="/">the overview</Link>.
      </p>
    </section>
  );
}


