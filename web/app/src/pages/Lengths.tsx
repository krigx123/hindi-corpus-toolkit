import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HBars } from "../charts/HBars";
import { Histogram } from "../charts/Histogram";
import { LineChart } from "../charts/LineChart";
import { AksharaBreakdown } from "../components/Akshara";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, Icon, PageHead, Segmented, Skeleton } from "../components/ui";
import { getJSON, type CodePoint, type Json } from "../lib/api";
import { BY_KIND } from "../lib/conventions";
import { dec, int, pct } from "../lib/format";
import { useResults } from "../lib/useResults";

/* Phase 1, station 5: how long sentences and words are, and how one word is spelled several ways.
   Histograms and variant groups come from the snapshot; the word breakdown from the API. */

const NAMES: Record<string, string> = {
  bbc_news: "BBC Hindi", oneindia_boom: "OneIndia and BOOM", bhaskar_news: "Dainik Bhaskar",
  movie_reviews: "Film reviews", hdtb_treebank: "Treebank", literature: "Literature",
};
const NEWS = ["bbc_news", "oneindia_boom", "bhaskar_news"];

export default function Lengths() {
  const { data, error, loading } = useResults();
  const p = data?.phase1 as Json | undefined;
  return (
    <div className="page">
      <PageHead hi="लंबाई और वर्तनी: वाक्य, शब्द, अक्षर" title="Lengths and spelling variants"
        lede={p ? <>The median Hindi sentence in the corpus has {p.sentence_length_words.all.median} words; news runs longer than fiction. A running word is {dec(p.word_length_means.tokens_aksharas, 1)} aksharas long, and many words are spelled more than one way.</> : undefined} />
      {loading && <Skeleton h="20rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the corpus figures" />}
      {p && (
        <>
          <SentenceLengths p={p} />
          <WordLengths p={p} />
          <Variants p={p} />
          <NextStation path="/lengths" note="analyse your own text in one go" />
        </>
      )}
    </div>
  );
}

function SentenceLengths({ p }: { p: Json }) {
  const hist = p.sentence_length_histograms_by_source as Record<string, Record<string, number>>;
  const desc = p.sentence_length_words as Record<string, Json>;
  const ids = Object.keys(NAMES).filter((k) => hist[k]);
  const [pick, setPick] = useState("bbc_news");
  const [cmp, setCmp] = useState("literature");
  const MAXL = 60;
  const series = (id: string) => {
    const h = hist[id];
    const tot = Object.values(h).reduce((a, b) => a + b, 0) || 1;
    return Array.from({ length: MAXL }, (_, i) => [i + 1, (h[String(i + 1)] ?? 0) / tot] as [number, number]);
  };
  const a = series(pick), b = series(cmp);
  const ymax = Math.max(...a.map((x) => x[1]), ...b.map((x) => x[1]));
  const yticks = [0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.12].filter((t) => t <= ymax * 1.15);
  const all = desc.all;
  const rows = ids.map((id) => ({ key: id, label: NAMES[id], sub: `${NEWS.includes(id) ? "news" : id === "literature" ? "fiction and essays" : id === "movie_reviews" ? "reviews" : "treebank"} · mean ${dec(desc[id].mean, 1)}`, value: desc[id].median, finding: id === pick }));
  return (
    <section className="section" aria-labelledby="sl-h">
      <div className="grid-2">
        <Figure level={2} title={<span id="sl-h">Median sentence length by source</span>}
          caption={<>Words per sentence after splitting. All sources together: median {all.median}, mean {dec(all.mean, 1)}; 9 in 10 sentences have {all.p10} to {all.p90} words.</>}
          note={<span>Dashed line: median of all {int(all.n)} sentences ({all.median} words).</span>}
          table={<div className="table-wrap"><table className="timetable"><thead><tr><th>Source</th><th className="n">Sentences</th><th className="n">Median</th><th className="n">Mean</th><th className="n">10th–90th percentile</th><th className="n">Longest</th></tr></thead>
            <tbody>{ids.map((id) => <tr key={id}><th scope="row">{NAMES[id]}</th><td className="n">{int(desc[id].n)}</td><td className="n">{desc[id].median}</td><td className="n">{dec(desc[id].mean, 1)}</td><td className="n">{desc[id].p10}–{desc[id].p90}</td><td className="n">{int(desc[id].max)}</td></tr>)}
              <tr className="total"><th scope="row">All</th><td className="n">{int(all.n)}</td><td className="n">{all.median}</td><td className="n">{dec(all.mean, 1)}</td><td className="n">{all.p10}–{all.p90}</td><td className="n">{int(all.max)}</td></tr></tbody></table></div>}>
          <HBars ariaLabel="Median sentence length by source" rows={rows} max={Math.max(...rows.map((r) => r.value)) * 1.1} format={(v) => `${v} words`} labelWidth="13rem"
            refs={[{ value: all.median, label: `all ${all.median}` }]} />
        </Figure>
        <Figure level={2} title={<span>The whole distribution, two sources at a time</span>}
          caption={<>Share of sentences with each length, up to {MAXL} words. Gold: {NAMES[pick]}; grey dashed: {NAMES[cmp]}.</>}
          controls={
            <div className="row">
              <div className="field"><label htmlFor="sl-a" className="field-label" style={{ fontSize: "var(--t-xs)" }}>Gold</label>
                <select id="sl-a" value={pick} onChange={(e) => setPick(e.target.value)}>{ids.filter((id) => id !== cmp).map((id) => <option key={id} value={id}>{NAMES[id]}</option>)}</select></div>
              <div className="field"><label htmlFor="sl-b" className="field-label" style={{ fontSize: "var(--t-xs)" }}>Grey</label>
                <select id="sl-b" value={cmp} onChange={(e) => setCmp(e.target.value)}>{ids.filter((id) => id !== pick).map((id) => <option key={id} value={id}>{NAMES[id]}</option>)}</select></div>
            </div>
          }
          table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Words</th><th className="n">{NAMES[pick]}</th><th className="n">{NAMES[cmp]}</th></tr></thead>
            <tbody>{a.filter((_, i) => i < 40).map(([l, v], i) => <tr key={l}><td className="n">{l}</td><td className="n">{pct(v)}</td><td className="n">{pct(b[i][1])}</td></tr>)}</tbody></table></div>}>
          <LineChart ariaLabel={`Sentence length distributions: ${NAMES[pick]} against ${NAMES[cmp]}`} height={300}
            series={[{ name: NAMES[cmp], points: b, dashed: true }, { name: NAMES[pick], points: a, finding: true }]}
            x={{ scale: "linear", domain: [1, MAXL], ticks: [1, 10, 20, 30, 40, 50, 60], format: (v) => String(v), label: "words in the sentence" }}
            y={{ scale: "linear", domain: [0, yticks[yticks.length - 1] || ymax], ticks: yticks, format: (v) => `${Math.round(v * 100)}%`, label: "share of sentences" }}
            marker={{ x: desc[pick].median, label: `median ${desc[pick].median}` }} />
          <div className="legend-inline"><span className="key"><span className="sw line finding" />{NAMES[pick]}</span><span className="key"><span className="sw line dashed" />{NAMES[cmp]}</span></div>
        </Figure>
      </div>
    </section>
  );
}

const EXAMPLES = ["क्षत्रिय", "स्त्री", "फ़िल्म", "हिन्दी", "यहाँ", "पोस्‍ट"];

function WordLengths({ p }: { p: Json }) {
  const h = p.word_length_histograms as Record<string, Record<string, number>>;
  const m = p.word_length_means as Record<string, number>;
  const [unit, setUnit] = useState<"tokens" | "types">("tokens");
  const bins = (key: string, max: number) => {
    const src = h[`${unit}_${key}`];
    const tot = Object.values(src).reduce((a, b) => a + b, 0) || 1;
    // values in percent, so the axis scales to the data (the histogram rounds its top to a nice number)
    const out = Array.from({ length: max }, (_, i) => ({ label: String(i + 1), value: (100 * (src[String(i + 1)] ?? 0)) / tot }));
    const over = (100 * Object.entries(src).filter(([k]) => Number(k) > max).reduce((a, [, v]) => a + v, 0)) / tot;
    out.push({ label: `${max + 1}+`, value: over });
    return out;
  };
  return (
    <section className="section" aria-labelledby="wl-h">
      <div className="section-head">
        <div>
          <h2 id="wl-h">Word length: aksharas or code points?</h2>
          <p>A reader counts aksharas, the written syllables: क्ष, स्त्री, हि. A computer counts Unicode code points, and one akshara can be four or five of them. In running text a word averages {dec(m.tokens_aksharas, 2)} aksharas but {dec(m.tokens_codepoints, 2)} code points; a distinct word, {dec(m.types_aksharas, 2)} and {dec(m.types_codepoints, 2)}.</p>
        </div>
        <Segmented label="Count" value={unit} onChange={setUnit} options={[{ value: "tokens", label: "Running words" }, { value: "types", label: "Distinct words" }]} />
      </div>
      <WordBreaker />
      <div className="grid-2" style={{ marginTop: "var(--s4)" }}>
        <Figure title={<span>In aksharas (mean {dec(m[`${unit}_aksharas`], 2)})</span>}
          table={<HistTable bins={bins("aksharas", 10)} />}>
          <Histogram ariaLabel={`Word length in aksharas, ${unit === "tokens" ? "running words" : "distinct words"}`} bins={bins("aksharas", 10)}
            yFormat={(v) => `${Math.round(v)}%`} xLabel="aksharas" yLabel="share of words" height={240} />
        </Figure>
        <Figure title={<span>In code points (mean {dec(m[`${unit}_codepoints`], 2)})</span>}
          table={<HistTable bins={bins("codepoints", 11)} />}>
          <Histogram ariaLabel={`Word length in code points, ${unit === "tokens" ? "running words" : "distinct words"}`} bins={bins("codepoints", 11)}
            yFormat={(v) => `${Math.round(v)}%`} xLabel="code points" yLabel="share of words" height={240} finding={false} />
        </Figure>
      </div>
    </section>
  );
}

function HistTable({ bins }: { bins: { label: string; value: number }[] }) {
  return (
    <div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Length</th><th className="n">Share</th></tr></thead>
      <tbody>{bins.map((b) => <tr key={b.label}><td className="n">{b.label}</td><td className="n">{pct(b.value / 100)}</td></tr>)}</tbody></table></div>
  );
}

type Split = { word: string; aksharas: string[]; akshara_count: number; codepoints: CodePoint[] };

function WordBreaker() {
  const [w, setW] = useState("क्षत्रिय");
  const [d, setD] = useState<Split | null>(null);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => {
    const word = w.trim().split(/\s+/)[0];
    if (!word) { setD(null); return; }
    const ac = new AbortController();
    const t = setTimeout(() => getJSON<Split>(`/api/phase1/aksharas/${encodeURIComponent(word)}`, ac.signal).then((r) => { setD(r); setErr(null); }).catch((e) => { if (!ac.signal.aborted) setErr(e); }), 200);
    return () => { clearTimeout(t); ac.abort(); };
  }, [w]);
  return (
    <div className="panel word-breaker">
      <div className="row" style={{ alignItems: "end" }}>
        <div className="field" style={{ flex: "1 1 12rem" }}>
          <label htmlFor="wb-w">Break a word apart</label>
          <input id="wb-w" type="text" lang="hi" value={w} onChange={(e) => setW(e.target.value)} />
        </div>
        <div className="headline-chips" role="group" aria-label="Example words">
          {EXAMPLES.map((x) => <button key={x} type="button" className="chip" lang="hi" aria-pressed={w === x} onClick={() => setW(x)}>{x}</button>)}
        </div>
      </div>
      {err != null && <ErrorNote error={err} title="Could not split this word" />}
      {d && (
        <div className="wb-out" aria-live="polite">
          {d.akshara_count === 0 && !/[\u0900-\u097f]/.test(d.word) ? (
            <p className="field-label">No Devanagari in this word: aksharas apply to Indic scripts only. It has {d.codepoints.length} code points.</p>
          ) : <p className="field-label">{d.akshara_count} akshara{d.akshara_count === 1 ? "" : "s"} (what a reader counts), {d.codepoints.length} code points (what a computer counts)</p>}
          <AksharaBreakdown aksharas={d.aksharas} codepoints={d.codepoints} />
        </div>
      )}
    </div>
  );
}

function Variants({ p }: { p: Json }) {
  const { data } = useResults();
  const vc = data?.phase2?.part2b_cross_publisher?.variant_counts?.["फ़िल्म/फिल्म"] as Record<string, [number, number]> | undefined;
  const v = p.variants as Json;
  const groups = v.top_groups as [string, number][][];
  const kinds = (v.top_group_kinds ?? groups.map(() => [])) as string[][];
  const kindNames = Object.keys(v.kind_counts ?? {});
  const [kind, setKind] = useState<string>("all");
  const shown = useMemo(() => groups.map((g, i) => ({ g, k: kinds[i] })).filter((x) => kind === "all" || x.k.includes(kind)).slice(0, 24), [groups, kinds, kind]);
  return (
    <section className="section" aria-labelledby="var-h">
      <div className="section-head">
        <div>
          <h2 id="var-h">One word, several spellings</h2>
          <p>{int(v.types_merged)} word types are other spellings of a word already in the corpus, in {int(v.groups)} groups. They differ only in a nukta, chandrabindu against anusvara, a nasal consonant against anusvara, or the य of गयी and गये. Colours are the Orthography lens’s convention colours.</p>
        </div>
      </div>
      <div className="row" role="group" aria-label="Filter by convention" style={{ marginBottom: "var(--s3)" }}>
        <button type="button" className="chip" aria-pressed={kind === "all"} onClick={() => setKind("all")}>All</button>
        {kindNames.map((k) => (
          <button key={k} type="button" className="mark-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            <span className={`sw-mark mk mk-${k}`} lang="hi" aria-hidden="true">{BY_KIND[k]?.example}</span>
            <span>{BY_KIND[k]?.label ?? k}</span><span className="n">{int(v.kind_counts[k])}</span>
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="timetable variant-table">
          <thead><tr><th>Spellings, most frequent first <span className="th-note">(groups ordered by how often the second spelling is used)</span></th><th>Convention</th><th>Split between spellings</th><th className="n">Total</th></tr></thead>
          <tbody>
            {shown.map(({ g, k }) => {
              const tot = g.reduce((a, [, c]) => a + c, 0);
              return (
                <tr key={g.map(([w]) => w).join("|")}>
                  <td className="hi" lang="hi">{g.slice(0, 4).map(([w, c], i) => <span key={i} className="var-sp">{w}<span className="xs muted"> {int(c)}</span></span>)}{g.length > 4 && <span className="xs muted"> +{g.length - 4} more</span>}</td>
                  <td>{k.map((x) => <span key={x} className={`var-kind mk mk-${x}`}>{BY_KIND[x]?.label ?? x}</span>)}</td>
                  <td><span className="split-bar" role="img" aria-label={g.map(([w, c]) => `${w} ${pct(c / tot, 0)}`).join(", ")}>
                    {g.slice(0, 4).map(([, c], i) => <span key={i} className={`split-seg s${i}`} style={{ width: `${(c / tot) * 100}%` }} />)}
                  </span><span className="xs muted">{pct(g[0][1] / tot, 0)} use the first spelling</span></td>
                  <td className="n">{int(tot)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="bridge panel">
        <div>
          <p className="bridge-hi" lang="hi">यहीं से दूसरा चरण शुरू होता है</p>
          <p className="bridge-en"><strong>Where Phase 2 begins.</strong> These spellings are not random: each newsroom has its own habit.
            {vc && <> In BBC Hindi’s training articles फ़िल्म has a nukta {int(vc.bbc_train[0])} times and lacks it {int(vc.bbc_train[1])} times; in Dainik Bhaskar’s test articles, {int(vc.bhaskar_test[0])} against {int(vc.bhaskar_test[1])}.</>}
            {" "}Counted across a whole article, habits like this identify the publisher.</p>
        </div>
        <Link className="btn primary" to="/lens">Open the Orthography lens <Icon name="arrow" /></Link>
      </div>
    </section>
  );
}
