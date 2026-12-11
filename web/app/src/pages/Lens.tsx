import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HBars } from "../charts/HBars";
import { LineChart } from "../charts/LineChart";
import { DiffText, MarkedText } from "../components/MarkedText";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, Icon, PageHead, Segmented, Skeleton } from "../components/ui";
import { getJSON, postJSON, type Article, type LensResult } from "../lib/api";
import { CONVENTIONS, GROUP_LABEL } from "../lib/conventions";
import { dec, int, pct, prob } from "../lib/format";

const pts = (v: number) => `${(v * 100).toFixed(1)} pts`;
import { useDebounced } from "../lib/useDebounced";

export const TEST_WORDS = "फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्‍ट";
const MIN_WORDS = 25;           // below this the paper's model is barely above chance (see snippet_length)
const FIRM_WORDS = 100;         // the paper needs about this many words for a reliable guess
const REPLAY_STEPS = [5, 10, 15, 20, 25, 35, 50, 75, 100, 150, 200, 300, 400];

type Hist = { words: number; p: number; publisher: string };

/** The first n Devanagari words of a text, cut the same way as 11_fingerprint.py (first_n_words). */
function firstNWords(t: string, n: number) {
  const re = /[ऀ-ॣॱ-ॿ]+/g;
  let m: RegExpExecArray | null; let k = 0; let end = t.length;
  while ((m = re.exec(t))) { k++; if (k === n) { end = m.index + m[0].length + 1; break; } }
  return k < n ? t : t.slice(0, end);
}

const MIN_GUESS = 10;            // below this many Devanagari words the plate names no publisher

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
  const [replay, setReplay] = useState<{ step: number; of: number; words: number } | null>(null);
  const lastText = useRef("");
  const replayStop = useRef(false);
  const firmRef = useRef<HTMLElement>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState<number | null>(null);
  const debounced = useDebounced(text, 280);
  const replaying = replay != null;

  useEffect(() => {
    getJSON<Article[]>("/api/samples-articles").then((a) => {
      setArticles(a);
      // preload the first article only if the reader has not started typing meanwhile
      if (a.length && !touched.current) { setText(a[0].text); setArticleId(a[0].id); }
    }).catch(setError);
  }, []);

  const record = useCallback((t: string, r: LensResult) => {
    const continues = t.startsWith(lastText.current.slice(0, Math.max(0, lastText.current.length - 2)));
    lastText.current = t;
    const p = r.prediction;
    if (!continues) setHist([]);
    if (!p || r.n_words < MIN_GUESS) return;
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

  async function runReplay() {
    const full = text;
    const total = res?.n_words ?? 0;
    const steps = [...REPLAY_STEPS.filter((s) => s < total), total];
    replayStop.current = false; setHist([]); lastText.current = ""; setSpotlight(null);
    // keep the page height steady while the text is cut short, so nothing jumps on a projector
    if (readingRef.current) setHold(readingRef.current.offsetHeight);
    for (let i = 0; i < steps.length; i++) {
      if (replayStop.current) break;
      setReplay({ step: i + 1, of: steps.length, words: steps[i] });
      const part = firstNWords(full, steps[i]);
      try {
        const r = await postJSON<LensResult>("/api/orthography", { text: part });
        setRes(r); record(part, r);
      } catch (e) { setError(e); break; }
      await new Promise((ok) => setTimeout(ok, 420));
    }
    setReplay(null); setHold(null);
    lastText.current = full;
  }

  const pick = (id: string) => {
    touched.current = true;
    setArticleId(id); setSpotlight(null);
    const a = articles.find((x) => x.id === id);
    if (a) { setText(a.text); setHist([]); lastText.current = ""; }
  };
  const article = articles.find((a) => a.id === articleId) ?? null;
  const tests = articles.filter((a) => a.source === "test");
  const webs = articles.filter((a) => a.source === "web");

  const stale = !replaying && (loading || debounced !== text);
  return (
    <div className="page">
      <PageHead hi="वर्तनी लेंस: लिखावट से न्यूज़रूम की पहचान" title="Orthography lens"
        lede={<>See <em>how</em> a Hindi news text is written, and which newsroom that alone points to.</>} />

      <div className="grid-lens">
        <div className="stack">
          <section className="panel lens-input" aria-label="Text to read">
            <div className="lens-input-row">
              <div className="field" style={{ flex: "1 1 15rem" }}>
                <label htmlFor="lens-sample">Sample article</label>
                <select id="lens-sample" value={articleId} onChange={(e) => pick(e.target.value)}>
                  <option value="" disabled>{text ? "Your own text" : "Choose an article…"}</option>
                  {tests.length > 0 && (
                    <optgroup label="Phase 2 test split (publisher known, never trained on)">
                      {tests.map((a) => <option key={a.id} value={a.id}>{a.title} · {a.words} words</option>)}
                    </optgroup>
                  )}
                  <optgroup label="Unedited web news (publisher unknown)">
                    {webs.map((a) => <option key={a.id} value={a.id}>{a.title} · {a.words} words</option>)}
                  </optgroup>
                </select>
              </div>
              <div className="row" style={{ alignSelf: "end" }}>
                <button className="btn" type="button" onClick={() => { touched.current = true; setText(TEST_WORDS); setArticleId(""); setHist([]); setSpotlight(null); }}>Test words</button>
                <button className="btn" type="button" onClick={() => { touched.current = true; setText(""); setArticleId(""); setHist([]); setSpotlight(null); lastText.current = ""; }}>Clear</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="lens-text">Hindi news text <span className="muted">(paste or type; the view follows)</span></label>
              <textarea id="lens-text" lang="hi" rows={2} style={{ minHeight: "4.5rem" }} value={text} spellCheck={false}
                onChange={(e) => { touched.current = true; setText(e.target.value); setArticleId(""); }} placeholder="यहाँ हिन्दी समाचार का पाठ चिपकाएँ…" />
            </div>
          </section>

          {error != null && <ErrorNote error={error} title="The lens could not read this text" />}
          {res?.prediction && res.n_words >= MIN_GUESS && (
            <a className="pred-summary" href="#pred-h">
              Predicted: <strong>{res.prediction.name_en}</strong> {prob(res.prediction.probabilities[0].p)}
              {article?.publisher && <> · actual {article.name_en} {article.publisher === res.prediction.publisher ? "· correct" : "· missed"}</>}
              <span className="ps-go">See why <Icon name="down" size={14} /></span>
            </a>
          )}

          <section aria-labelledby="reading-h">
            <div className="section-head reading-head">
              <div>
                <h2 id="reading-h" style={{ fontSize: "var(--t-lg)" }}>{view === "marks" ? "The text, with its conventions marked" : "What normalisation changes"}</h2>
                <p className="small muted" aria-live="polite" style={{ margin: 0 }}>
                  {replay ? <>Replaying: the first {int(res?.n_words ?? replay.words)} words</>
                    : res ? <>{int(res.n_words)} Devanagari words · {int(res.n_chars)} characters{loading ? " · updating…" : ""}</>
                    : text.trim() ? "Reading…" : "Waiting for text."}
                </p>
              </div>
              <Segmented label="Show" hideLabel value={view} onChange={setView}
                options={[{ value: "marks", label: "Conventions" }, { value: "diff", label: "Normalise" }]} />
            </div>
            {res && view === "marks" && <MarkChips counts={res.mark_counts} spotlight={spotlight} setSpotlight={setSpotlight} />}
            {res ? (
              <div ref={readingRef} style={hold ? { minHeight: hold } : undefined} className={`reading${stale ? " is-stale" : ""}`} lang="hi" tabIndex={0} aria-label={view === "marks" ? "Text with orthographic conventions marked" : "Text with normalisation changes"}>
                {view === "marks" ? <MarkedText segments={res.segments} spotlight={spotlight} /> : <DiffText ops={res.diff} />}
              </div>
            ) : !text.trim() ? (
              <div className="reading muted">Paste a Hindi news article above, or choose a sample. Try the test words: <button className="chip" type="button" lang="hi" onClick={() => { touched.current = true; setText(TEST_WORDS); }}>{TEST_WORDS}</button></div>
            ) : <Skeleton h="14rem" />}
            {res && view === "diff" && (
              <p className="small muted" style={{ marginTop: "var(--s2)" }}>
                {res.changed ? <>Struck through: as written. Underlined: what <code>normalize_orthography()</code> writes instead. Nothing is hidden.</> : "Normalisation changes nothing in this text."}
              </p>
            )}
          </section>
        </div>

        <aside className="stack sticky" aria-label="Predicted publisher">
          <Prediction res={res} stale={stale} article={article} />
          {res?.prediction && res.n_words >= MIN_GUESS && (
            <Firming ref={firmRef} res={res} hist={hist} replay={replay}
              onReplay={() => (replaying ? (replayStop.current = true) : runReplay())} canReplay={(res?.n_words ?? 0) > MIN_WORDS} />
          )}
        </aside>
      </div>

      {res && <Legend counts={res.mark_counts} spotlight={spotlight} setSpotlight={setSpotlight} />}
      {res?.prediction && res.n_words >= MIN_GUESS && res.prediction.drivers.length > 0 && <Drivers res={res} />}
      {res && <FeatureTable res={res} />}
      <NextStation path="/lens" note="is the fake-news benchmark reading the newsroom too?" />
    </div>
  );
}

/** Compact toggle chips directly above the text: what each colour means, how often it occurs, and a spotlight. */
function MarkChips({ counts, spotlight, setSpotlight }: { counts: Record<string, number>; spotlight: string | null; setSpotlight: (k: string | null) => void }) {
  const sel = CONVENTIONS.find((c) => c.kind === spotlight);
  if (!CONVENTIONS.some((c) => (counts[c.kind] ?? 0) > 0)) return <p className="small muted mark-chips">No marked conventions in this text.</p>;
  return (
    <div className="mark-chips">
      <div className="mark-chip-row" role="group" aria-label="Conventions in this text: select one to show only it">
        {CONVENTIONS.filter((c) => (counts[c.kind] ?? 0) > 0 || spotlight === c.kind).map((c) => {
          const n = counts[c.kind] ?? 0;
          return (
            <button key={c.kind} type="button" className="mark-chip" aria-pressed={spotlight === c.kind} disabled={n === 0 && spotlight !== c.kind}
              onClick={() => setSpotlight(spotlight === c.kind ? null : c.kind)}>
              <span className={`sw-mark mk mk-${c.kind}`} lang="hi" aria-hidden="true">{c.example}</span>
              <span>{c.label}</span><span className="n">{int(n)}</span>
            </button>
          );
        })}
      </div>
      {sel && (
        <p className="mark-rule" aria-live="polite">
          <strong>{sel.label}.</strong> {sel.rule} Normalised to: {sel.normalisesTo}.{" "}
          <button type="button" className="linklike" onClick={() => setSpotlight(null)}>Show all conventions</button>
        </p>
      )}
    </div>
  );
}

function Prediction({ res, stale, article }: { res: LensResult | null; stale: boolean; article: Article | null }) {
  if (!res) return <div className="plate is-empty"><div className="plate-en">Predicted publisher</div><p className="small">appears here</p></div>;
  if (!res.prediction) {
    return <ErrorNote title="Publisher model not available" error={res.model_error ?? "Model missing."} />;
  }
  const p = res.prediction;
  const top = p.probabilities[0];
  const tooLittle = res.n_words < MIN_GUESS;
  const tentative = !tooLittle && res.n_words < FIRM_WORDS;
  const reach = res.snippet_length.filter((x) => x.words <= res.n_words).at(-1);
  const truth = article?.publisher && !tooLittle ? article : null;
  return (
    <section className="panel" aria-labelledby="pred-h" style={{ opacity: stale ? 0.8 : 1, transition: "opacity 150ms ease-out" }}>
      <h2 id="pred-h" className="panel-title">Predicted publisher, from orthography alone</h2>
      {tooLittle ? (
        <div className="plate is-empty" aria-live="polite">
          <div className="plate-en">Not enough Hindi to guess</div>
          <p className="small">{res.n_words === 0 ? "No Devanagari words found." : `${res.n_words} of at least ${MIN_GUESS} Devanagari words.`} The model reads only Hindi spelling and punctuation.</p>
        </div>
      ) : (
        <div className={`plate${tentative ? " is-tentative" : ""}`} aria-live="polite">
          {tentative && <div className="plate-flag">Early guess: {res.n_words} words, under {FIRM_WORDS}</div>}
          <div className="plate-hi" lang="hi">{p.name_hi}</div>
          <div className="plate-en">{p.name_en}</div>
          <div className="plate-meta"><span>model confidence</span><strong>{prob(top.p)}</strong></div>
          {reach && <div className="plate-meta plate-reach"><span>paper’s model right at {reach.words} words</span><strong>{pct(reach.accuracy)}</strong></div>}
          {truth && (
            <div className="plate-meta plate-truth">
              <span>actual publisher</span>
              <strong>{truth.name_en} {truth.publisher === p.publisher ? "· correct" : "· missed"}</strong>
            </div>
          )}
        </div>
      )}
      {tentative && <p className="small" style={{ marginTop: "var(--s2)" }}>{res.n_words < MIN_WORDS ? `Below ${MIN_WORDS} words the paper’s model is close to chance.` : `The paper needs about ${FIRM_WORDS} words for a reliable guess.`} Confidence is not accuracy: keep adding text.</p>}
      {!tooLittle && (
        <div className="pbars" style={{ marginTop: "var(--s4)" }} role="list" aria-label="Probability for each publisher">
          {p.probabilities.map((q, i) => (
            <div className={`pbar${i === 0 ? " top" : ""}`} key={q.publisher} role="listitem">
              <span className="who"><span className="who-hi" lang="hi">{q.name_hi}</span>{q.name_en}</span>
              <span className="track" aria-hidden="true"><span className="fill" style={{ width: `${q.p * 100}%` }} /></span>
              <span className="pct">{prob(q.p)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="xs muted" style={{ marginTop: "var(--s3)" }}>Gradient-boosting model on the 35 features, trained on the Phase 2 publisher split. Publisher names and URLs are removed before the features are counted.</p>
    </section>
  );
}

const Firming = forwardRef<HTMLElement, { res: LensResult; hist: Hist[]; replay: { step: number; of: number; words: number } | null; onReplay: () => void; canReplay: boolean }>(function Firming({ res, hist, replay, onReplay, canReplay }, ref) {
  const replaying = replay != null;
  const paper = res.snippet_length.map((s) => [s.words, s.accuracy] as [number, number]);
  const x = Math.min(Math.max(res.n_words, 5), 1000);
  const reach = res.snippet_length.filter((s) => s.words <= res.n_words).at(-1);
  const h100 = res.snippet_length.find((s) => s.words === 100);
  const mine = hist.filter((h) => h.words >= 5).map((h) => [Math.min(h.words, 1000), h.p] as [number, number]);
  // drop paper labels that would sit on this text's final label (log-x distance, value distance)
  const last = mine.at(-1);
  const paperLabels = paper.filter(([w, acc]) => !(last && Math.abs(Math.log(w / last[0])) < 0.45 && Math.abs(acc - last[1]) < 0.2)).map(([w]) => w);
  return (
    <section className="panel" aria-labelledby="firm-h" ref={ref}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--s2)" }}>
        <h2 id="firm-h" className="panel-title" style={{ margin: 0 }}>How sure, as the text grows</h2>
        <button className="btn small" type="button" onClick={onReplay} disabled={!canReplay && !replaying}>
          {replaying ? "Stop" : "Replay word by word"}
        </button>
      </div>
      {replay && <p className="replay-progress" aria-live="polite">Step {replay.step} of {replay.of} · {int(replay.words)} words<span className="replay-bar" aria-hidden="true"><span style={{ width: `${(replay.step / replay.of) * 100}%` }} /></span></p>}
      <p className="xs" style={{ fontWeight: 600 }} aria-live="polite">
        {int(res.n_words)} words read
        {reach ? <> · the paper's model was right {pct(reach.accuracy)} of the time on test articles cut to {reach.words} words</> : <> · under {res.snippet_length[0]?.words ?? 10} words the paper measured nothing</>}
      </p>
      <LineChart
        height={300} width={400}
        ariaLabel={`Paper: accuracy by words seen${h100 ? `, ${pct(h100.accuracy)} at 100 words` : ""}. This text: probability of the leading publisher, ${pct(res.prediction!.probabilities[0].p)} at ${res.n_words} words.`}
        series={[
          { name: "paper accuracy", points: paper, labelPoints: true, dashed: true, labelAt: paperLabels },
          ...(mine.length ? [{ name: "this text", points: mine, finding: true, labelPoints: mine.length < 3, labelLast: true }] : []),
        ]}
        x={{ scale: "log", domain: [5, 1000], ticks: [10, 25, 100, 400], format: (v) => String(v), label: "words read" }}
        y={{ scale: "linear", domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => `${Math.round(v * 100)}%`, label: "" }}
        refs={[{ y: 1 / 6, label: "chance" }]}
        marker={{ x, label: `${res.n_words} words` }}
        pointFormat={(v) => `${Math.round(v * 100)}%`}
      />
      <div className="legend-inline">
        <span className="key"><span className="sw line finding" />this text: probability of its leading publisher</span>
        <span className="key"><span className="sw line dashed" />paper: share of test articles right at N words</span>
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
});

function Legend({ counts, spotlight, setSpotlight }: { counts: Record<string, number>; spotlight: string | null; setSpotlight: (k: string | null) => void }) {
  return (
    <section className="section" aria-labelledby="legend-h">
      <div className="section-head" style={{ marginBottom: "var(--s2)" }}>
        <h2 id="legend-h">The rule behind each mark</h2>
        <p className="small" style={{ margin: 0 }}>Select a row, or a chip above the text, to show only that convention.</p>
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
        caption={<>For each feature: how many percentage points the probability of <strong>{p.name_en}</strong> would drop if this text had the typical value of that feature (the training median) instead of its own. The bigger the drop, the more that feature drove the guess. When the model is very sure, no single feature moves it much: the guess rests on several conventions at once.</>}
        table={
          <div className="table-wrap">
            <table className="timetable">
              <thead><tr><th>Feature</th><th className="n">This text</th><th className="n">Typical</th><th>Unit</th><th className="n">Drop (percentage points)</th></tr></thead>
              <tbody>{p.drivers.map((d) => (
                <tr key={d.feature}><th scope="row">{d.label}</th><td className="n">{d.value == null ? "absent" : dec(d.value)}</td><td className="n">{d.typical == null ? "absent" : dec(d.typical)}</td><td>{d.unit}</td><td className="n">{pts(d.effect)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        }>
        <HBars ariaLabel={`Features that drove the prediction of ${p.name_en}`} format={(v) => pts(v)} labelWidth="18rem"
          rows={p.drivers.map((d, i) => ({
            key: d.feature, finding: i === 0, value: d.effect, label: d.label,
            sub: <>this text {d.value == null ? "absent" : dec(d.value)} · typical {d.typical == null ? "absent" : dec(d.typical)} <span className="muted">({d.unit})</span></>,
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


