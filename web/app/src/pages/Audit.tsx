import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HBars, type HBarRow } from "../charts/HBars";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, PageHead, Segmented, Skeleton } from "../components/ui";
import { getJSON, postJSON, type DetectResult, type DetectorSample, type Json, type Score } from "../lib/api";
import { int, pct, prob } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { MODEL_NAMES } from "../lib/models";
import { useResults } from "../lib/useResults";


const PUB: Record<string, string> = { aajtak: "AajTak", asianet: "Asianet News", boom: "BOOM", oneindia: "OneIndia", bbc: "BBC Hindi", bhaskar: "Dainik Bhaskar" };
type Metric = "accuracy" | "macro_f1";
const pp = (v: number) => `${(v * 100).toFixed(1)} pts`;
/** signed change in percentage points: −1.4 pts, +0.3 pts (an improvement) */
const delta = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)} pts`;

export default function Audit() {
  const { data, error, loading } = useResults();
  const a = data?.phase2.part2_shortcut_audit;
  const g = data?.phase2.part2c_genre_probe;
  return (
    <div className="page">
      <PageHead hi="शॉर्टकट जाँच: डिटेक्टर ख़बर पढ़ता है या न्यूज़रूम?" title="Shortcut audit"
        lede={a ? <>Does a Hindi fake-news detector read the news, or the newsroom? Probes that never read a word get close to the full detectors, because in this benchmark the “fake” class is mostly fact-check articles from a few publishers.</> : undefined} />
      {loading && <Skeleton h="20rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the results" />}
      {a && g && (
        <>
          <Probes a={a} />
          <Levels a={a} />
          <LeaveOut a={a} />
          <BbcAlarms g={g} />
          <TryDetector examples={g.examples_bbc_flagged_fake_by_both as string[]} />
        </>
      )}
      <NextStation path="/audit" />
    </div>
  );
}

function Probes({ a }: { a: Json }) {
  const [metric, setMetric] = useState<Metric>("accuracy");
  const [scope, setScope] = useState<"all" | "within">("all");
  const get = (x: Json): Score | undefined => (x?.all ? x[scope] : scope === "all" ? x : undefined);
  const rows: HBarRow[] = [];
  const add = (key: string, label: string, sub: string, s: Score | undefined, finding = false) => {
    if (s) rows.push({ key, label, sub, value: s[metric], finding });
  };
  add("maj", "Always say “real”", "majority class", get(a.probe_majority));
  add("len", "Length only", "number of words", get(a.probe_length_only));
  add("pub", "Publisher only", "who published it, nothing else", get(a.probe_publisher_prior));
  add("orth", "Orthography only", "35 spelling and punctuation features, no words", get(a.probe_orthography_only), true);
  add("orth1", "Orthography after de-styling", "same features after normalisation", get(a.probe_orthography_only_after_L1));
  Object.keys(MODEL_NAMES).forEach((m) => add(m, MODEL_NAMES[m], "full detector, reads the words", a.levels.L0_raw[m]?.[scope]));
  const maj = get(a.probe_majority);
  const fullBest = Math.max(...Object.keys(MODEL_NAMES).map((m) => a.levels.L0_raw[m][scope][metric]));
  const orth = get(a.probe_orthography_only)!;
  const scopeText = scope === "all" ? `whole test set (${int(a.sizes.test)} articles)` : `only publishers with both labels (${a.mixed_publishers.map((p: string) => PUB[p] ?? p).join(", ")})`;
  return (
    <section className="section" aria-labelledby="probes-h">
      <Figure level={2} id="probes" title={<span id="probes-h">Content-blind probes against full detectors</span>}
        caption={<>On the {scopeText}, a model that sees only spelling and punctuation reaches {pct(orth[metric])} {metric === "accuracy" ? "accuracy" : "macro-F1"}; the best full detector reaches {pct(fullBest)}.</>}
        controls={<>
          <Segmented label="Metric" value={metric} onChange={setMetric} options={[{ value: "accuracy", label: "Accuracy" }, { value: "macro_f1", label: "Macro-F1" }]} />
          <Segmented label="Test set" value={scope} onChange={setScope} options={[{ value: "all", label: "Whole" }, { value: "within", label: "Mixed publishers" }]} />
        </>}
        note={<>{maj && <span>Dashed line: always answering “real” ({pct(maj[metric])}).</span>}{scope === "within" && <span>Majority and length probes were scored on the whole test set only.</span>}</>}
        table={<ScoreTable rows={rows} metric={metric} />}>
        <HBars ariaLabel="Probe and detector scores" rows={rows} max={1} format={(v) => pct(v)} labelWidth="17rem"
          refs={maj ? [{ value: maj[metric], label: `majority ${pct(maj[metric])}` }] : []}
          ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormat={(v) => `${v * 100}%`} />
      </Figure>
    </section>
  );
}

function ScoreTable({ rows, metric }: { rows: HBarRow[]; metric: Metric }) {
  return (
    <div className="table-wrap"><table className="timetable">
      <thead><tr><th>Model or probe</th><th>What it sees</th><th className="n">{metric === "accuracy" ? "Accuracy" : "Macro-F1"}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.key} className={r.finding ? "is-finding" : undefined}><th scope="row">{r.label}</th><td className="small">{r.sub}</td><td className="n">{pct(r.value)}</td></tr>)}</tbody>
    </table></div>
  );
}

function Levels({ a }: { a: Json }) {
  const [scope, setScope] = useState<"all" | "within">("all");
  const models = Object.keys(MODEL_NAMES);
  const rows: HBarRow[] = models.flatMap((m) => {
    const L0 = a.levels.L0_raw[m][scope].macro_f1, L1 = a.levels.L1_destyled[m][scope].macro_f1, L2 = a.levels.L2_degenred[m][scope].macro_f1;
    return [
      { key: `${m}-1`, label: MODEL_NAMES[m], sub: "de-styled", value: Math.max(0, L0 - L1), display: delta(L1 - L0) },
      { key: `${m}-2`, label: "", sub: "de-styled and de-genred", value: Math.max(0, L0 - L2), display: delta(L2 - L0), finding: true },
    ];
  });
  const drops = models.map((m) => a.levels.L0_raw[m][scope].macro_f1 - a.levels.L2_degenred[m][scope].macro_f1);
  const lows = models.map((m) => a.levels.L2_degenred[m][scope].macro_f1);
  return (
    <section className="section" aria-labelledby="levels-h">
      <Figure level={2} title={<span id="levels-h">Take away the style, then the genre words</span>}
        caption={<>De-styled: spelling normalised, publisher names and links removed. De-genred: also the fact-check vocabulary (फ़ैक्ट चेक, दावा, वायरल, फ़र्ज़ी…). Macro-F1 falls by only {pp(Math.min(...drops))} to {pp(Math.max(...drops))}, and every detector still scores at least {pct(Math.min(...lows))}: what remains is the shape of a fact-check article, not a judgement of truth.</>}
        controls={<Segmented label="Test set" value={scope} onChange={setScope} options={[{ value: "all", label: "Whole" }, { value: "within", label: "Mixed publishers" }]} />}
        note={<><Keys items={[["context", "de-styled"], ["finding", "de-styled and de-genred: the finding"]]} />
          <span>Bars show the drop in macro-F1 from the raw text, in percentage points, starting at zero; a “+” is a small gain (no bar).</span></>}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th>Detector</th><th className="n">Raw</th><th className="n">De-styled</th><th className="n">De-styled and de-genred</th><th className="n">Change</th></tr></thead>
            <tbody>{models.map((m) => (
              <tr key={m}><th scope="row">{MODEL_NAMES[m]}</th>
                <td className="n">{pct(a.levels.L0_raw[m][scope].macro_f1)}</td><td className="n">{pct(a.levels.L1_destyled[m][scope].macro_f1)}</td>
                <td className="n">{pct(a.levels.L2_degenred[m][scope].macro_f1)}</td>
                <td className="n">{delta(a.levels.L2_degenred[m][scope].macro_f1 - a.levels.L0_raw[m][scope].macro_f1)}</td></tr>
            ))}</tbody>
          </table></div>
        } tableLabel="Show macro-F1 at each level">
        <HBars ariaLabel="Drop in macro-F1 when style and genre words are removed" rows={rows} format={pp} labelWidth="17rem" />
      </Figure>
    </section>
  );
}

function LeaveOut({ a }: { a: Json }) {
  const [model, setModel] = useState("tfidf_word_lr");
  const lpo = a.leave_publisher_out as Record<string, Json>;
  const rows: HBarRow[] = Object.entries(lpo).flatMap(([p, r]) => [
    { key: `${p}-0`, label: PUB[p] ?? p, sub: `raw · ${pct(r.fake_share, 0)} of its articles are “fake”`, value: r.L0_raw[model].accuracy },
    { key: `${p}-2`, label: "", sub: "de-genred", value: r.L2_degenred[model].accuracy, finding: true },
  ]);
  return (
    <section className="section" aria-labelledby="lpo-h">
      <Figure level={2} title={<span id="lpo-h">Leave one publisher out</span>}
        caption={<>Train without one publisher, then test on all of its articles. Accuracy stays high even for a publisher the detector has never seen, because fact-check articles look alike across newsrooms. BOOM publishes only fact-checks, so for BOOM accuracy equals the share it calls “fake”.</>}
        controls={
          <div className="field">
            <label htmlFor="lpo-model" className="field-label" style={{ fontSize: "var(--t-xs)" }}>Detector</label>
            <select id="lpo-model" value={model} onChange={(e) => setModel(e.target.value)} style={{ minWidth: "16rem" }}>
              {Object.entries(MODEL_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        }
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th>Held-out publisher</th><th className="n">Articles</th><th className="n">“Fake” share</th><th className="n">Accuracy, raw</th><th className="n">Accuracy, de-genred</th><th className="n">Macro-F1, raw</th><th className="n">Macro-F1, de-genred</th></tr></thead>
            <tbody>{Object.entries(lpo).map(([p, r]) => (
              <tr key={p}><th scope="row">{PUB[p] ?? p}</th><td className="n">{int(r.test_size)}</td><td className="n">{pct(r.fake_share, 1)}</td>
                <td className="n">{pct(r.L0_raw[model].accuracy)}</td><td className="n">{pct(r.L2_degenred[model].accuracy)}</td>
                <td className="n">{pct(r.L0_raw[model].macro_f1)}</td><td className="n">{pct(r.L2_degenred[model].macro_f1)}</td></tr>
            ))}</tbody>
          </table></div>
        }>
        <Keys items={[["context", "raw text"], ["finding", "de-genred: still high on a publisher never seen"]]} />
        <HBars ariaLabel="Accuracy on a held-out publisher, raw and de-genred" rows={rows} max={1} format={(v) => pct(v)} labelWidth="17rem"
          ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormat={(v) => `${v * 100}%`} />
      </Figure>
    </section>
  );
}

function BbcAlarms({ g }: { g: Json }) {
  const models = Object.keys(g.flagged_fake_share);
  const [model, setModel] = useState(models[0]);
  const f = g.flagged_fake_share[model];
  const cats = Object.entries(f.bbc_by_category as Record<string, number>).sort((x, y) => y[1] - x[1]);
  const max = Math.max(...models.flatMap((m) => Object.values(g.flagged_fake_share[m].bbc_by_category as Record<string, number>))) * 1.05;
  const social = models.map((m) => g.flagged_fake_share[m].bbc_by_category.Social as number);
  const rows: HBarRow[] = cats.map(([c, v]) => ({ key: c, label: c, sub: `${pct(g.bbc_genre_word_share_by_category[c], 0)} mention viral posts or claims`, value: v, finding: c === "Social" }));
  return (
    <section className="section" aria-labelledby="bbc-h">
      <Figure level={2} title={<span id="bbc-h">Real BBC Hindi news flagged as fake, by section</span>}
        caption={<>The detectors were applied to {int(g.bbc_articles)} BBC Hindi and {int(g.bhaskar_articles)} Dainik Bhaskar articles they never saw; all are real news. They flag {pct(Math.min(...social), 0)} to {pct(Math.max(...social), 0)} of BBC's <strong>Social</strong> section (stories about social-media posts) as fake, against {pct(f.bhaskar_all)} of Bhaskar.</>}
        controls={
          <div className="field">
            <label htmlFor="bbc-model" className="field-label" style={{ fontSize: "var(--t-xs)" }}>Detector</label>
            <select id="bbc-model" value={model} onChange={(e) => setModel(e.target.value)} style={{ minWidth: "16rem" }}>
              {models.map((k) => <option key={k} value={k}>{MODEL_NAMES[k] ?? k}</option>)}
            </select>
          </div>
        }
        note={<span>Dashed lines: share flagged across all BBC articles ({pct(f.bbc_all)}) and all Bhaskar articles ({pct(f.bhaskar_all)}).</span>}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th>BBC section</th><th className="n">Flagged as fake</th><th className="n">Mention viral posts or claims</th></tr></thead>
            <tbody>
              {cats.map(([c, v]) => <tr key={c} className={c === "Social" ? "is-finding" : undefined}><th scope="row">{c}</th><td className="n">{pct(v)}</td><td className="n">{pct(g.bbc_genre_word_share_by_category[c])}</td></tr>)}
              <tr><th scope="row">All BBC</th><td className="n">{pct(f.bbc_all)}</td><td /></tr>
              <tr><th scope="row">All Dainik Bhaskar</th><td className="n">{pct(f.bhaskar_all)}</td><td /></tr>
            </tbody>
          </table></div>
        }>
        <HBars ariaLabel="Share of real BBC articles flagged as fake, by section" rows={rows} max={max} format={(v) => pct(v)} labelWidth="17rem"
          ticks={[0, 0.1, 0.2, 0.3, 0.4, 0.5].filter((t) => t <= max)} tickFormat={(v) => `${Math.round(v * 100)}%`}
          refs={[{ value: f.bbc_all, label: `all BBC ${pct(f.bbc_all)}` }]} />
      </Figure>
    </section>
  );
}

const KIND_LABEL: Record<DetectorSample["kind"], string> = {
  bbc_flagged: "Genuine BBC Hindi stories the detector flags as fake",
  benchmark_fake: "Fact-check articles from the benchmark (labelled fake)",
  benchmark_real: "News reports from the benchmark (labelled real)",
};

function TryDetector({ examples }: { examples: string[] }) {
  const [samples, setSamples] = useState<DetectorSample[] | null>(null);
  const [sampleId, setSampleId] = useState("");
  const [text, setText] = useState("");
  const [res, setRes] = useState<DetectResult | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const deb = useDebounced(text, 350);
  // long sample articles (exported with the models); the results file's headlines are the fallback
  useEffect(() => {
    getJSON<DetectorSample[]>("/api/detector-samples").then((s) => {
      setSamples(s);
      if (s.length) { setSampleId(s[0].id); setText(s[0].text); } else setText(examples[0] ?? "");
    }).catch(() => { setSamples([]); setText(examples[0] ?? ""); });
  }, [examples]);
  useEffect(() => {
    if (!deb.trim()) { setRes(null); return; }
    const ac = new AbortController();
    setBusy(true);
    postJSON<DetectResult>("/api/detect", { text: deb }, ac.signal)
      .then((r) => { setRes(r); setErr(null); }).catch((e) => { if (!ac.signal.aborted) setErr(e); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [deb]);
  const sample = samples?.find((s) => s.id === sampleId && s.text === text) ?? null;
  const pick = (id: string) => { const s = samples?.find((x) => x.id === id); if (s) { setSampleId(id); setText(s.text); } };
  const kinds = (["bbc_flagged", "benchmark_fake", "benchmark_real"] as const).filter((k) => samples?.some((s) => s.kind === k));
  const flips = res ? res.raw.label !== res.normalised.label : false;
  const shift = res ? res.normalised.p_fake - res.raw.p_fake : 0;
  return (
    <section className="section" aria-labelledby="try-h">
      <div className="section-head">
        <div>
          <h2 id="try-h">Try the detector</h2>
          <p>Two word TF-IDF detectors trained on the fake-news benchmark, as in the audit above: one on the text as published, one on de-styled text (spelling normalised). The first sample is a genuine BBC Hindi story. Pick another or paste any Hindi news text.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="stack">
          {samples && samples.length > 0 && (
            <div className="field">
              <label htmlFor="try-sample">Sample article</label>
              <select id="try-sample" value={sample ? sampleId : ""} onChange={(e) => pick(e.target.value)}>
                <option value="" disabled>Your own text</option>
                {kinds.map((k) => (
                  <optgroup key={k} label={KIND_LABEL[k]}>
                    {samples.filter((s) => s.kind === k).map((s) => <option key={s.id} value={s.id}>{s.title.slice(0, 56)}{s.title.length > 56 ? "…" : ""} · {s.words} words</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor="try-text">Text for the detector</label>
            <textarea id="try-text" lang="hi" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {sample && (
            <p className="small">
              <strong>Actually {sample.label}:</strong> {sample.source}.{" "}
              {sample.kind === "bbc_flagged" ? "Every BBC article in the study is real news." : "Label from the benchmark's test split, which the detectors never trained on."}
            </p>
          )}
          {samples && samples.length === 0 && examples.length > 0 && (
            <div>
              <p className="field-label" id="ex-label">Real BBC Hindi headlines that two detectors flagged as fake</p>
              <div className="headline-chips" role="group" aria-labelledby="ex-label">
                {examples.map((e) => (
                  <button key={e} type="button" className="chip" lang="hi" aria-pressed={text === e} onClick={() => setText(e)}>{e}</button>
                ))}
              </div>
              <p className="xs muted" style={{ marginTop: "var(--s2)" }}>Headlines only: re-export the models (python web/dev.py --setup-models) to get full sample articles.</p>
            </div>
          )}
        </div>
        <div className="stack" aria-live="polite" style={{ opacity: busy ? 0.7 : 1, transition: "opacity 150ms" }}>
          {err != null && <ErrorNote error={err} title="The detector is not available" />}
          {!res && err == null && <div className="verdict-empty">{text.trim() ? "Reading…" : "Type or pick an article to see the verdict."}</div>}
          {res && res.n_words < 3 && (
            <div className="verdict-empty">Not enough Hindi to judge: {res.n_words === 0 ? "no Devanagari words found" : `only ${res.n_words} Devanagari word${res.n_words === 1 ? "" : "s"}`}. The detector was trained on Hindi news.</div>
          )}
          {res && res.n_words >= 3 && (
            <>
              <div className="verdict">
                {(["raw", "normalised"] as const).map((k) => {
                  const wrong = sample != null && res[k].label !== sample.label;
                  return (
                    <div className="v" key={k}>
                      <div className="lbl">{k === "raw" ? "As written" : "Spelling normalised"}</div>
                      <div className="big">{res[k].label === "fake" ? "Fake" : "Real"}</div>
                      <div className="small">p(fake) = <strong className="num">{prob(res[k].p_fake)}</strong>{sample && <> · {wrong ? "wrong" : "right"}</>}</div>
                      <div className="pbar top" style={{ gridTemplateColumns: "1fr", marginTop: "var(--s2)" }}>
                        <span className="track" aria-hidden="true"><span className="fill" style={{ width: `${res[k].p_fake * 100}%`, background: res[k].label === "fake" ? "var(--finding)" : "var(--context)" }} /></span>
                      </div>
                      <div className="xs muted" style={{ marginTop: "var(--s2)" }}>{k === "raw" ? "detector trained on text as published" : res.model_normalised ? "detector trained on normalised text" : "same detector, normalised input"}</div>
                    </div>
                  );
                })}
              </div>
              <p className="small">
                Normalising changed {res.changed_words === 0 ? "no words" : `${int(res.changed_words)} of ${int(res.n_words)} words`}; p(fake) moved {shift >= 0 ? "up" : "down"} by {Math.abs(shift * 100).toFixed(1)} points.{" "}
                {flips ? "The verdict flips: part of the decision was the newsroom's spelling." : res.raw.label === "fake" ? "The verdict stays fake: the detector reacts to the words of a fact-check (viral, claim, truth), not only the spelling." : "The verdict stays real."}
              </p>
              {res.model_note && <p className="xs muted">{res.model_note}</p>}
              <div>
                <p className="field-label">Words pushing towards “fake” (as written)</p>
                {res.raw.towards_fake.length ? (
                  <ul className="term-list" style={{ marginTop: "var(--s2)" }}>{res.raw.towards_fake.map((t) => <li key={t.term} lang="hi">{t.term}<span className="w">+{t.weight.toFixed(2)}</span></li>)}</ul>
                ) : <p className="small muted">None.</p>}
              </div>
              <div>
                <p className="field-label">Words pushing towards “real” (as written)</p>
                {res.raw.towards_real.length ? (
                  <ul className="term-list" style={{ marginTop: "var(--s2)" }}>{res.raw.towards_real.map((t) => <li key={t.term} lang="hi">{t.term}<span className="w">−{t.weight.toFixed(2)}</span></li>)}</ul>
                ) : <p className="small muted">None.</p>}
              </div>
              {res.model.test && <p className="xs muted">On the benchmark's own test split these detectors score {pct(res.model.test.accuracy)}{res.model_normalised?.test ? <> and {pct(res.model_normalised.test.accuracy)}</> : null} accuracy. See also the <Link to="/lens">Orthography lens</Link>.</p>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Keys({ items }: { items: [("finding" | "context"), string][] }) {
  return (
    <div className="legend-inline" style={{ marginBottom: "var(--s3)" }}>
      {items.map(([k, t]) => <span className="key" key={t}><span className={`sw ${k}`} />{t}</span>)}
    </div>
  );
}
