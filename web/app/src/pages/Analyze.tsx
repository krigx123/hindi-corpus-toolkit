import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NextStation } from "../components/ChapterStrip";
import { HBars } from "../charts/HBars";
import { Histogram } from "../charts/Histogram";
import { LineChart } from "../charts/LineChart";
import { DiffText } from "../components/MarkedText";
import { ErrorNote, Figure, Icon, PageHead, Segmented, Skeleton, TabPanel, Tabs } from "../components/ui";
import { getJSON, postBlob, postJSON, type AnalyzeResult, type Sample } from "../lib/api";
import { dec, int, pct, signed } from "../lib/format";

type Source = "sample" | "paste" | "upload";
type Tab = "clean" | "coverage" | "zipf" | "growth" | "sentences" | "lengths" | "variants" | "downloads";
const TABS: { id: Tab; label: string }[] = [
  { id: "clean", label: "Raw vs clean" }, { id: "coverage", label: "Coverage" }, { id: "zipf", label: "Zipf" },
  { id: "growth", label: "Vocabulary growth" }, { id: "sentences", label: "Sentences" }, { id: "lengths", label: "Lengths" },
  { id: "variants", label: "Spelling variants" }, { id: "downloads", label: "Downloads" },
];
/** Where each result is explained in depth (the Phase 1 stations). */
const DEEPER: Partial<Record<Tab, { to: string; station: string; what: string }>> = {
  clean: { to: "/cleaning", station: "Cleaning lab", what: "step through each cleaning rule on this kind of text" },
  coverage: { to: "/vocabulary", station: "Vocabulary", what: "drag along the corpus coverage curve and compare your text with it" },
  zipf: { to: "/vocabulary", station: "Vocabulary", what: "the corpus Zipf curve, raw and clean" },
  growth: { to: "/vocabulary", station: "Vocabulary", what: "the corpus Heaps curve and fitted law" },
  sentences: { to: "/sentences", station: "Sentence splitter", what: "see the rule behind every sentence break" },
  lengths: { to: "/lengths", station: "Lengths and variants", what: "lengths by source, and a word broken into aksharas and code points" },
  variants: { to: "/lengths", station: "Lengths and variants", what: "the corpus’s spelling-variant groups, and the bridge to Phase 2" },
};
const EXPORT_FILES = ["sentences.txt", "sentences_tokenized.txt", "frequency.tsv", "frequency_raw.tsv", "coverage.tsv", "noise_categories.tsv",
  "sentence_lengths.tsv", "spelling_variants.tsv", "report.json", "input_original.txt", "input_cleaned.txt", "README.txt"];

export default function Analyze() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [source, setSource] = useState<Source>("sample");
  const [sampleId, setSampleId] = useState("web_news");
  const [sampleText, setSampleText] = useState("");
  const [paste, setPaste] = useState("");
  const [upload, setUpload] = useState<{ name: string; text: string } | null>(null);
  const [presegmented, setPreseg] = useState(false);
  const [dedup, setDedup] = useState(true);
  const [res, setRes] = useState<AnalyzeResult | null>(null);
  const [analysed, setAnalysed] = useState<{ text: string; presegmented: boolean; dedup: boolean; label: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("clean");
  const [zipBusy, setZipBusy] = useState(false);

  useEffect(() => { getJSON<Sample[]>("/api/samples").then(setSamples).catch(setError); }, []);
  useEffect(() => {
    if (source !== "sample") return;
    getJSON<Sample & { text: string }>(`/api/samples/${sampleId}`).then((s) => { setSampleText(s.text); setPreseg(s.presegmented); }).catch(setError);
  }, [sampleId, source]);

  const text = source === "sample" ? sampleText : source === "paste" ? paste : upload?.text ?? "";
  const label = source === "sample" ? samples.find((s) => s.id === sampleId)?.title ?? "Sample" : source === "paste" ? "Pasted text" : upload?.name ?? "Upload";

  async function run(t = text, opts = { presegmented, dedup }, lab = label) {
    if (!t.trim()) { setError(new Error("Paste or upload some Hindi text first.")); return; }
    setBusy(true); setError(null);
    try {
      const r = await postJSON<AnalyzeResult>("/api/analyze", { text: t, ...opts });
      setRes(r); setAnalysed({ text: t, ...opts, label: lab });
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  // analyse the default sample once it has loaded, so the page opens on real results
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (auto && sampleText && source === "sample") { setAuto(false); run(sampleText, { presegmented, dedup }, label); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleText]);

  async function downloadZip() {
    if (!analysed) return;
    setZipBusy(true);
    try {
      const blob = await postBlob("/api/export", { text: analysed.text, presegmented: analysed.presegmented, dedup: analysed.dedup });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "hindi_analysis.zip"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { setError(e); } finally { setZipBusy(false); }
  }

  return (
    <div className="page">
      <PageHead hi="अपना पाठ: पूरा विश्लेषण" title="Analyze Hindi text"
        lede={<>Everything the Phase 1 stations show, on your own text in one go: what cleaning removed, coverage, Zipf, sentences, lengths and spelling variants, with a ZIP of every output. Each line is a paragraph.</>} />
      <div className="grid-analyze">
        <form className="panel stack sticky" onSubmit={(e) => { e.preventDefault(); run(); }} aria-labelledby="in-h">
          <h2 id="in-h" className="panel-title" style={{ margin: 0 }}>Input</h2>
          <Segmented label="Text source" value={source} onChange={setSource}
            options={[{ value: "sample", label: "Sample" }, { value: "paste", label: "Paste" }, { value: "upload", label: "Upload" }]} />
          {source === "sample" && (
            <div className="field">
              <label htmlFor="an-sample">Sample text</label>
              <select id="an-sample" value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
                {samples.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
              <p className="xs muted">{samples.find((s) => s.id === sampleId)?.description}</p>
            </div>
          )}
          {source === "paste" && (
            <div className="field">
              <label htmlFor="an-paste">Hindi text</label>
              <textarea id="an-paste" lang="hi" rows={8} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="एक पंक्ति, एक अनुच्छेद…" />
            </div>
          )}
          {source === "upload" && (
            <div className="field">
              <label htmlFor="an-file">A UTF-8 .txt file, one paragraph per line</label>
              <input id="an-file" type="file" accept=".txt,text/plain" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setUpload({ name: f.name, text: await f.text() });
              }} />
              {upload && <p className="xs muted">{upload.name}: {int(upload.text.length)} characters</p>}
            </div>
          )}
          <div className="field">
            <label className="check"><input type="checkbox" checked={presegmented} onChange={(e) => setPreseg(e.target.checked)} /> One sentence per line (skip sentence splitting)</label>
            <label className="check"><input type="checkbox" checked={dedup} onChange={(e) => setDedup(e.target.checked)} /> Remove duplicate paragraphs</label>
          </div>
          <div className="row">
            <button className="btn primary" type="submit" disabled={busy || !text.trim()}>{busy ? "Analysing…" : "Analyze"}</button>
            <button className="btn" type="button" onClick={downloadZip} disabled={!analysed || zipBusy}>
              <Icon name="download" /> {zipBusy ? "Preparing…" : "Download ZIP"}
            </button>
          </div>
          {analysed && <p className="xs muted" aria-live="polite">Showing: {analysed.label}{res ? `, analysed in ${int(res.elapsed_ms)} ms` : ""}</p>}
        </form>

        <div className="stack" style={{ minWidth: 0 }}>
          {error != null && <ErrorNote error={error} title="Could not analyse" />}
          {!res && busy && <><Skeleton h="5rem" /><Skeleton h="22rem" /></>}
          {res && (
            <div style={{ opacity: busy ? 0.6 : 1, transition: "opacity 150ms" }}>
              <Summary r={res} />
              <div style={{ marginTop: "var(--s5)" }}>
                <Tabs label="Analysis views" idBase="an" tabs={TABS} value={tab} onChange={setTab} />
                <TabPanel idBase="an" id={tab}>
                  {DEEPER[tab] && (
                    <p className="deeper small">In depth: <Link to={DEEPER[tab]!.to}>{DEEPER[tab]!.station}</Link>, to {DEEPER[tab]!.what}.</p>
                  )}
                  {tab === "clean" && <CleanTab r={res} />}
                  {tab === "coverage" && <CoverageTab r={res} />}
                  {tab === "zipf" && <ZipfTab r={res} />}
                  {tab === "growth" && <GrowthTab r={res} />}
                  {tab === "sentences" && <SentencesTab r={res} />}
                  {tab === "lengths" && <LengthsTab r={res} />}
                  {tab === "variants" && <VariantsTab r={res} />}
                  {tab === "downloads" && (
                    <section className="panel">
                      <h3 style={{ fontSize: "var(--t-lg)" }}>Download everything</h3>
                      <p className="small" style={{ marginTop: "var(--s2)" }}>One ZIP with every output of this analysis, made by <code>hindi_corpus.export</code> (the same files as the Streamlit app and the CLI). All files are UTF-8; the .tsv files open in Excel or Google Sheets.</p>
                      <ul className="small file-list">{EXPORT_FILES.map((f) => <li key={f}><code>{f}</code></li>)}</ul>
                      <button className="btn primary" type="button" onClick={downloadZip} disabled={zipBusy} style={{ marginTop: "var(--s4)" }}>
                        <Icon name="download" /> {zipBusy ? "Preparing…" : "Download all (ZIP)"}
                      </button>
                    </section>
                  )}
                </TabPanel>
              </div>
            </div>
          )}
        </div>
      </div>
      <NextStation path="/analyze" note="Phase 2 begins" />
    </div>
  );
}

function Summary({ r }: { r: AnalyzeResult }) {
  const rows: [string, string, number | null, number | null, (v: number | null) => string][] = [
    ["Tokens", "शब्द-संख्या", r.raw.tokens, r.clean.tokens, int],
    ["Types (distinct words)", "अलग शब्द", r.raw.types, r.clean.types, int],
    ["Type-token ratio", "", r.raw.ttr, r.clean.ttr, (v) => dec(v, 3)],
    ["Hapax (words seen once)", "", r.raw.hapax, r.clean.hapax, int],
    ["Zipf slope", "", r.raw.zipf_slope, r.clean.zipf_slope, (v) => (v == null ? "–" : signed(v, 2))],
  ];
  return (
    <div className="table-wrap">
      <table className="timetable">
        <caption>Raw text (split on spaces) against clean Devanagari words</caption>
        <thead><tr><th></th><th className="n"><span className="th-hi" lang="hi">कच्चा पाठ</span>Raw</th><th className="n"><span className="th-hi" lang="hi">साफ़ पाठ</span>Clean</th><th className="n">Change</th></tr></thead>
        <tbody>
          {rows.map(([en, , a, b, f]) => (
            <tr key={en}><th scope="row">{en}</th><td className="n">{f(a)}</td><td className="n">{f(b)}</td>
              <td className="n muted">{a && b && en !== "Zipf slope" && en !== "Type-token ratio" ? `${signed((b - a) / a * 100)}%` : ""}</td></tr>
          ))}
          <tr><th scope="row">Sentences</th><td className="n muted">–</td><td className="n">{int(r.sentences_total)}</td><td /></tr>
          <tr><th scope="row">Mean sentence length</th><td className="n muted">–</td><td className="n">{dec(r.sentence_lengths.mean ?? null, 1)} words</td><td /></tr>
          <tr><th scope="row">Mean word length</th><td className="n muted">–</td><td className="n">{dec(r.word_length_means.tokens_aksharas, 2)} aksharas</td><td /></tr>
        </tbody>
      </table>
    </div>
  );
}

function CleanTab({ r }: { r: AnalyzeResult }) {
  const noise = Object.entries(r.noise);
  const c = r.cleaning;
  const [show, setShow] = useState<"all" | "changed" | "dropped">("all");
  const pairs = r.paragraphs.filter((p) => show === "all" || (show === "dropped" ? p.status !== "kept" : p.status === "kept" && p.raw !== p.clean));
  return (
    <div className="stack">
      <Figure title="What the raw tokens are" caption="Each whitespace-separated token of the raw text, sorted by what it is. Only clean Devanagari words count as words after cleaning."
        table={<div className="table-wrap"><table className="timetable"><thead><tr><th>Kind</th><th className="n">Tokens</th><th className="n">Types</th><th>Examples</th></tr></thead>
          <tbody>{noise.map(([k, v]) => <tr key={k}><th scope="row">{v.label}</th><td className="n">{int(v.tokens)}</td><td className="n">{int(v.types)}</td><td className="hi small" lang="hi">{v.examples.slice(0, 5).map(([w]) => w).join("  ")}</td></tr>)}</tbody></table></div>}>
        <HBars ariaLabel="Raw tokens by kind" format={int} labelWidth="17rem"
          rows={noise.map(([k, v]) => ({ key: k, label: v.label, value: v.tokens, finding: k === "devanagari_word",
            display: `${int(v.tokens)} (${pct(v.tokens / r.raw.tokens)})` }))} />
      </Figure>
      <div className="table-wrap">
        <table className="timetable">
          <caption>Cleaning log</caption>
          <tbody>
            <tr><th scope="row">Paragraphs in</th><td className="n">{int(c.paragraphs_in)}</td><th scope="row">Paragraphs kept</th><td className="n">{int(c.paragraphs_out)}</td></tr>
            <tr><th scope="row">Dropped: not mostly Hindi</th><td className="n">{int(c.dropped_not_hindi)}</td><th scope="row">Dropped: duplicate</th><td className="n">{int(c.dropped_duplicate)}</td></tr>
            <tr><th scope="row">Invisible characters removed</th><td className="n">{int(c.invisible_chars_removed)}</td><th scope="row">Paragraphs without sentence punctuation</th><td className="n">{int(c.unpunctuated)}</td></tr>
          </tbody>
        </table>
      </div>
      <section aria-labelledby="pairs-h">
        <div className="section-head" style={{ marginBottom: "var(--s3)" }}>
          <div>
            <h3 id="pairs-h" style={{ fontSize: "var(--t-lg)" }}>Paragraph by paragraph</h3>
            <p className="small">The first {r.paragraphs.length} of {int(r.paragraphs_total)} paragraphs. Struck through: removed by cleaning; underlined: added (for example the space after ।).</p>
          </div>
          <Segmented label="Show paragraphs" hideLabel value={show} onChange={setShow}
            options={[{ value: "all", label: "All" }, { value: "changed", label: "Changed" }, { value: "dropped", label: "Dropped" }]} />
        </div>
        <div className="scroll-box" tabIndex={0} aria-label="Raw and clean paragraphs (scrolls)">
          <div className="pair pair-head"><div>Raw</div><div>After cleaning</div></div>
          {pairs.length === 0 && <p className="small muted" style={{ padding: "var(--s4)" }}>No paragraphs in this view.</p>}
          {pairs.map((p, i) => (
            <div key={i} className={`pair${p.status !== "kept" ? " dropped" : ""}`}>
              <div lang="hi"><span className="pair-tag">Raw</span>{p.raw}</div>
              <div lang="hi"><span className="pair-tag">After cleaning</span>
                {p.status === "kept" ? (p.raw === p.clean ? <><span className="status">unchanged</span>{p.clean}</> : <DiffText ops={p.diff} />)
                  : <span className="status">{p.status === "dropped_duplicate" ? "Dropped: duplicate paragraph" : "Dropped: not mostly Hindi"}</span>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function CoverageTab({ r }: { r: AnalyzeResult }) {
  const cov = (t: typeof r.clean) => t.coverage.map((c) => [c.coverage_pct, c.types_needed] as [number, number]);
  const maxY = Math.max(r.raw.types, r.clean.types, 10);
  const yt = [1, 10, 100, 1000, 10000, 100000, 1000000].filter((v) => v <= maxY * 1.5);
  const c50 = r.clean.coverage.find((c) => c.coverage_pct === 50);
  const c90 = r.clean.coverage.find((c) => c.coverage_pct === 90);
  return (
    <Figure title="How many words cover the text?"
      caption={c50 && c90 ? <>The {int(c50.types_needed)} most frequent clean words make up half of all running words; {int(c90.types_needed)} make up 90%.</> : "Types needed to cover each share of the running words."}
      table={
        <div className="table-wrap"><table className="timetable">
          <thead><tr><th className="n">Coverage</th><th className="n">Types needed (raw)</th><th className="n">Types needed (clean)</th><th className="n">% of clean vocabulary</th></tr></thead>
          <tbody>{r.clean.coverage.map((c, i) => <tr key={c.coverage_pct} className={c.coverage_pct === 50 || c.coverage_pct === 90 ? "is-finding" : undefined}>
            <td className="n">{c.coverage_pct}%</td><td className="n">{int(r.raw.coverage[i]?.types_needed)}</td><td className="n">{int(c.types_needed)}</td><td className="n">{dec(c.pct_of_vocabulary, 2)}%</td></tr>)}</tbody>
        </table></div>
      }
      tableLabel="Show the coverage table">
      <LineChart ariaLabel="Coverage curve: types needed for each coverage level, raw and clean"
        series={[{ name: "raw", points: cov(r.raw), dashed: true }, { name: "clean", points: cov(r.clean), finding: true, labelPoints: true, labelAt: [25, 50, 75, 90] }]}
        x={{ scale: "linear", domain: [0, 100], ticks: [0, 25, 50, 75, 90, 100], format: (v) => `${v}%`, label: "share of running words covered" }}
        y={{ scale: "log", domain: [1, yt.at(-1) ?? 10], ticks: yt, format: (v) => int(v), label: "most frequent types needed (log)" }}
        pointFormat={(v) => int(v)} />
      <div className="legend-inline"><span className="key"><span className="sw finding" />clean words</span><span className="key"><span className="sw context" />raw tokens (dashed)</span></div>
    </Figure>
  );
}

function ZipfTab({ r }: { r: AnalyzeResult }) {
  const maxR = Math.max(...r.zipf.raw.map((p) => p[0]), 10);
  const maxF = Math.max(...r.zipf.raw.map((p) => p[1]), 10);
  const decades = (m: number) => [1, 10, 100, 1000, 10000, 100000, 1e6].filter((v) => v <= m * 1.01);
  return (
    <div className="stack">
      <Figure title="Zipf's law: frequency against rank"
        caption={<>On log-log axes word frequency falls almost on a straight line. Fitted slope (ranks 10 to 10,000): clean {dec(r.clean.zipf_slope, 2)}, raw {dec(r.raw.zipf_slope, 2)}. Slopes are not computed for very short texts.</>}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th className="n">Rank</th><th>Word</th><th className="n">Frequency</th><th className="n">% of words</th></tr></thead>
            <tbody>{r.clean.top.slice(0, 40).map(([w, f], i) => <tr key={w}><td className="n">{i + 1}</td><td className="hi" lang="hi">{w}</td><td className="n">{int(f)}</td><td className="n">{pct(f / r.clean.tokens, 2)}</td></tr>)}</tbody>
          </table></div>
        } tableLabel="Show the 40 most frequent clean words">
        <LineChart ariaLabel="Zipf plot, log rank against log frequency, raw and clean"
          series={[{ name: "raw", points: r.zipf.raw, dashed: true }, { name: "clean", points: r.zipf.clean, finding: true }]}
          x={{ scale: "log", domain: [1, maxR], ticks: decades(maxR), format: (v) => int(v), label: "rank (log)" }}
          y={{ scale: "log", domain: [1, maxF], ticks: decades(maxF), format: (v) => int(v), label: "frequency (log)" }} />
        <div className="legend-inline"><span className="key"><span className="sw finding" />clean words</span><span className="key"><span className="sw context" />raw tokens (dashed)</span></div>
      </Figure>
    </div>
  );
}

function GrowthTab({ r }: { r: AnalyzeResult }) {
  const pts = r.heaps.points;
  const maxX = Math.max(...pts.map((p) => p[0]), 100);
  const maxY = Math.max(...pts.map((p) => p[1]), 10);
  return (
    <Figure title="Vocabulary growth (Heaps' law)"
      caption={<>New words keep appearing as more text is read. Fitted law: V ≈ {dec(r.heaps.K, 1)} · N<sup>{dec(r.heaps.beta, 2)}</sup> (needs at least a few thousand words to be meaningful).</>}
      table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Words read</th><th className="n">Distinct words seen</th></tr></thead>
        <tbody>{pts.filter((_, i) => i % Math.ceil(pts.length / 20) === 0 || i === pts.length - 1).map(([n, v]) => <tr key={n}><td className="n">{int(n)}</td><td className="n">{int(v)}</td></tr>)}</tbody></table></div>}>
      <LineChart ariaLabel="Vocabulary growth: distinct words against words read"
        series={[{ name: "clean", points: pts, finding: true }]}
        x={{ scale: "linear", domain: [0, maxX], ticks: [0, maxX / 4, maxX / 2, (3 * maxX) / 4, maxX].map(Math.round), format: (v) => int(v), label: "words read" }}
        y={{ scale: "linear", domain: [0, maxY], ticks: [0, maxY / 4, maxY / 2, (3 * maxY) / 4, maxY].map(Math.round), format: (v) => int(v), label: "distinct words" }} />
    </Figure>
  );
}

function SentencesTab({ r }: { r: AnalyzeResult }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const all = r.sentences.map((s, i) => ({ ...s, i: i + 1 }));
    return (q.trim() ? all.filter((s) => s.text.includes(q.trim())) : all).slice(0, 500);
  }, [r.sentences, q]);
  return (
    <section aria-labelledby="sent-h">
      <div className="section-head" style={{ marginBottom: "var(--s3)" }}>
        <div>
          <h3 id="sent-h" style={{ fontSize: "var(--t-lg)" }}>{int(r.sentences_total)} sentences</h3>
          <p className="small">Split after । ॥ ? ! and after a full stop unless it ends an abbreviation (डॉ.), an initial (एस. के.) or a decimal.{r.sentences_total > r.sentences.length ? ` The first ${int(r.sentences.length)} are listed; the ZIP has all.` : ""}</p>
        </div>
        <div className="field" style={{ minWidth: "14rem" }}>
          <label htmlFor="sent-q">Find in sentences</label>
          <input id="sent-q" type="search" lang="hi" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <p className="xs muted" aria-live="polite">{q.trim() ? `${int(shown.length)}${shown.length === 500 ? "+" : ""} matching` : `Showing ${int(shown.length)}`}</p>
      <ol className="sentences scroll-box" tabIndex={0} aria-label="Sentences">
        {shown.map((s) => (
          <li key={s.i}><span className="no">{s.i}</span><span className="txt" lang="hi">{s.text}</span><span className="wc">{s.words} words</span></li>
        ))}
      </ol>
    </section>
  );
}

function LengthsTab({ r }: { r: AnalyzeResult }) {
  const [unit, setUnit] = useState<"aksharas" | "codepoints">("aksharas");
  const [by, setBy] = useState<"tokens" | "types">("tokens");
  const sl = r.sentence_length_hist;
  const cap = Math.max(10, Math.min(60, r.sentence_lengths.p99 ?? 60));
  const sbins = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    for (let k = 1; k <= cap; k++) out.push({ label: String(k), value: sl.find(([x]) => x === k)?.[1] ?? 0 });
    const over = sl.filter(([x]) => x > cap).reduce((a, [, c]) => a + c, 0);
    if (over) out.push({ label: `>${cap}`, value: over });
    return out;
  }, [sl, cap]);
  const wl = r.word_lengths[`${by}_${unit}`] ?? {};
  const wmax = Math.min(16, Math.max(...Object.keys(wl).map(Number), 1));
  const wbins = Array.from({ length: wmax }, (_, i) => ({ label: String(i + 1), value: wl[String(i + 1)] ?? 0 }));
  const wover = Object.entries(wl).filter(([k]) => Number(k) > wmax).reduce((a, [, v]) => a + v, 0);
  if (wover) wbins.push({ label: `>${wmax}`, value: wover });
  const meanIdx = r.sentence_lengths.mean ? Math.min(Math.round(r.sentence_lengths.mean) - 1, sbins.length - 1) : -1;
  return (
    <div className="stack">
      <Figure title="Sentence length" caption={<>Words per sentence. Mean {dec(r.sentence_lengths.mean, 1)}, median {r.sentence_lengths.median ?? "–"}, 90% of sentences have at most {r.sentence_lengths.p90 ?? "–"} words.</>}
        table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Words</th><th className="n">Sentences</th></tr></thead>
          <tbody>{sbins.filter((b) => b.value).map((b) => <tr key={b.label}><td className="n">{b.label}</td><td className="n">{int(b.value)}</td></tr>)}</tbody></table></div>}>
        <Histogram bins={sbins} yFormat={(v) => int(v)} xLabel="words in the sentence" yLabel="sentences" ariaLabel="Histogram of sentence lengths in words"
          mark={meanIdx >= 0 ? { index: meanIdx, label: `mean ${dec(r.sentence_lengths.mean, 1)}` } : null} />
      </Figure>
      <Figure title="Word length" caption={<>Mean {dec(r.word_length_means[`${by}_${unit}`], 2)} {unit === "aksharas" ? "aksharas (written syllables; a conjunct counts once)" : "Unicode code points"} per {by === "tokens" ? "running word" : "distinct word"}.</>}
        controls={<>
          <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: "aksharas", label: "Aksharas" }, { value: "codepoints", label: "Code points" }]} />
          <Segmented label="Count" value={by} onChange={setBy} options={[{ value: "tokens", label: "Running words" }, { value: "types", label: "Distinct words" }]} />
        </>}
        table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Length</th><th className="n">{by === "tokens" ? "Running words" : "Distinct words"}</th></tr></thead>
          <tbody>{wbins.filter((b) => b.value).map((b) => <tr key={b.label}><td className="n">{b.label}</td><td className="n">{int(b.value)}</td></tr>)}</tbody></table></div>}>
        <Histogram bins={wbins} yFormat={(v) => int(v)} xLabel={`length in ${unit === "aksharas" ? "aksharas" : "code points"}`} yLabel={by === "tokens" ? "running words" : "distinct words"}
          ariaLabel={`Histogram of word lengths in ${unit}`} />
      </Figure>
    </div>
  );
}

function VariantsTab({ r }: { r: AnalyzeResult }) {
  return (
    <section aria-labelledby="var-h">
      <h3 id="var-h" style={{ fontSize: "var(--t-lg)" }}>Spelling variants</h3>
      <p className="small" style={{ margin: "var(--s2) 0 var(--s3)", maxWidth: "var(--measure)" }}>Words written in more than one way in this text: with and without nukta (ज़िंदगी / जिंदगी), chandrabindu or anusvara (पहुँच / पहुंच), nasal consonant or anusvara (हिन्दी / हिंदी), and य-spellings (गयी / गई). These are exactly the conventions the Orthography lens marks.</p>
      {r.variants.length === 0 ? <p className="notice">No word appears in two spellings in this text.</p> : (
        <div className="table-wrap"><table className="timetable">
          <thead><tr><th>Spellings (count)</th><th className="n">Total</th><th className="n">Share of the most common spelling</th></tr></thead>
          <tbody>{r.variants.map((g) => {
            const tot = g.reduce((a, [, c]) => a + c, 0);
            return <tr key={g.map(([w]) => w).join("|")}><td className="hi" lang="hi">{g.map(([w, c]) => `${w} (${c})`).join("  ·  ")}</td><td className="n">{int(tot)}</td><td className="n">{pct(g[0][1] / tot, 0)}</td></tr>;
          })}</tbody>
        </table></div>
      )}
    </section>
  );
}
