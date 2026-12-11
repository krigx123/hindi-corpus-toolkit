import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CoverageExplorer, coverageAt } from "../charts/CoverageExplorer";
import { HBars } from "../charts/HBars";
import { LineChart } from "../charts/LineChart";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, PageHead, Skeleton } from "../components/ui";
import { getJSON, postJSON, type CompareResult, type Json, type VocabEntry, type WordDetail } from "../lib/api";
import { dec, int, intIN, pct, signed } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { useResults } from "../lib/useResults";

/* Phase 1, station 4: the corpus vocabulary. Curves come from the snapshot; exact coverage, word lookups
   and "your text vs the corpus" come from the API, which holds every clean word type with its frequency. */

export default function Vocabulary() {
  const { data, error, loading } = useResults();
  const p = data?.phase1 as Json | undefined;
  return (
    <div className="page">
      <PageHead hi="शब्द-भंडार: कितने शब्द काफ़ी हैं?" title="Vocabulary"
        lede={p ? <>{int(p.clean.types)} different words, {int(p.clean.tokens)} running words. A few hundred of them make up half of all Hindi text; the long tail never ends.</> : undefined} />
      {loading && <Skeleton h="20rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the corpus figures" />}
      {p && (
        <>
          <Explorer p={p} />
          <WordSearch />
          <Curves p={p} />
          <YourText />
          <NextStation path="/vocabulary" note="how long are sentences and words?" />
        </>
      )}
    </div>
  );
}

function Explorer({ p }: { p: Json }) {
  const cov = p.clean.coverage as { coverage_pct: number; types_needed: number }[];
  const at = (q: number) => cov.find((c) => c.coverage_pct === q)?.types_needed ?? 1;
  const [n, setN] = useState(at(50));
  const dn = useDebounced(n, 120);
  const [exact, setExact] = useState<{ n: number; coverage: number; word_at_n: VocabEntry } | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getJSON<{ n: number; coverage: number; word_at_n: VocabEntry }>(`/api/phase1/vocab/coverage?n=${dn}`, ac.signal).then(setExact).catch(() => {});
    return () => ac.abort();
  }, [dn]);
  const clean = p.clean.coverage_curve as [number, number][];
  const raw = p.raw.coverage_curve as [number, number][];
  const shown = exact && exact.n === n ? exact.coverage * 100 : coverageAt(clean, n);
  const rawAt = coverageAt(raw, n);
  return (
    <section className="section" aria-labelledby="cov-h">
      <Figure level={2} title={<span id="cov-h">Drag along the curve: how much of Hindi do the top N words cover?</span>}
        caption={<>The {int(at(50))} most frequent words cover half of all running text, {int(at(90))} cover 90% and {int(at(99))} cover 99%: {pct(at(99) / p.clean.types, 0)} of the vocabulary. The grey dashed curve is the raw text before cleaning, where है। and है count separately, so the same N covers less.</>}
        controls={
          <div className="row" role="group" aria-label="Jump to a coverage level">
            {[50, 90, 99].map((q) => <button key={q} type="button" className="btn small" onClick={() => setN(at(q))}>{q}%</button>)}
          </div>
        }
        note={<span>Arrow keys move the cursor when it has focus; Page Up and Page Down double or halve N.</span>}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th className="n">Coverage</th><th className="n">Clean words needed</th><th className="n">Share of vocabulary</th><th className="n">Raw tokens needed</th></tr></thead>
            <tbody>{cov.map((c) => {
              const r = (p.raw.coverage as Json[]).find((x) => x.coverage_pct === c.coverage_pct);
              return <tr key={c.coverage_pct} className={c.coverage_pct === 90 ? "is-finding" : undefined}><td className="n">{c.coverage_pct}%</td><td className="n">{int(c.types_needed)}</td>
                <td className="n">{dec((c as Json).pct_of_vocabulary, 2)}%</td><td className="n">{r ? int(r.types_needed) : "–"}</td></tr>;
            })}</tbody>
          </table></div>
        }>
        <div className="cov-readout" aria-live="polite">
          <p><strong className="num">{int(n)}</strong> most frequent words cover <strong className="num finding-text">{dec(shown, 1)}%</strong> of the clean corpus
            <span className="muted"> (raw text: {dec(rawAt, 1)}%)</span></p>
          {exact && exact.n === n && <p className="small muted">Word number {int(n)} is <span lang="hi" className="hi strong">{exact.word_at_n.word}</span>, seen {int(exact.word_at_n.frequency)} times.</p>}
        </div>
        <CoverageExplorer clean={clean} raw={raw} n={n} onChange={setN} label={(v) => `${int(v)} words: ${dec(coverageAt(clean, v), 1)}%`} />
        <div className="legend-inline"><span className="key"><span className="sw line finding" />clean words</span><span className="key"><span className="sw line dashed" />raw whitespace tokens</span></div>
      </Figure>
    </section>
  );
}

function WordSearch() {
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 200);
  const [list, setList] = useState<VocabEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [word, setWord] = useState<string>("फ़िल्म");
  const [detail, setDetail] = useState<WordDetail | null>(null);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => {
    const ac = new AbortController();
    getJSON<{ results: VocabEntry[]; total: number }>(`/api/phase1/vocab/search?q=${encodeURIComponent(dq)}&limit=25`, ac.signal)
      .then((r) => { setList(r.results); setTotal(r.total); setErr(null); }).catch((e) => { if (!ac.signal.aborted) setErr(e); });
    return () => ac.abort();
  }, [dq]);
  useEffect(() => {
    if (!word) return;
    const ac = new AbortController();
    getJSON<WordDetail>(`/api/phase1/vocab/word/${encodeURIComponent(word)}`, ac.signal).then(setDetail).catch(() => {});
    return () => ac.abort();
  }, [word]);
  return (
    <section className="section" aria-labelledby="ws-h">
      <div className="section-head">
        <div>
          <h2 id="ws-h">Look up any word</h2>
          <p>All {int(total)} word types of the clean corpus, in frequency order. Select a word for its rank, its share of the text, its aksharas and its other spellings.</p>
        </div>
      </div>
      <div className="grid-2 ws-grid">
        <div className="stack">
          <div className="field">
            <label htmlFor="ws-q">Search (Devanagari; start of word first, then anywhere)</label>
            <input id="ws-q" type="search" lang="hi" value={q} onChange={(e) => setQ(e.target.value)} placeholder="फ़िल्म" />
          </div>
          {err != null && <ErrorNote error={err} title="The word list is not available" />}
          {list && (
            <div className="table-wrap ws-list">
              <table className="timetable">
                <thead><tr><th className="n">Rank</th><th>Word</th><th className="n">Frequency</th><th className="n">Share</th></tr></thead>
                <tbody>
                  {list.length === 0 && <tr><td colSpan={4} className="muted small">No word in the corpus contains “{dq}”.</td></tr>}
                  {list.map((r) => (
                    <tr key={r.word} className={r.word === word ? "is-finding" : undefined}>
                      <td className="n">{int(r.rank)}</td>
                      <td className="hi" lang="hi"><button type="button" className="linklike word-link" aria-pressed={r.word === word} onClick={() => setWord(r.word)}>{r.word}</button></td>
                      <td className="n">{int(r.frequency)}</td><td className="n">{pct(r.share, 3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div aria-live="polite">{detail ? <WordCard d={detail} onPick={setWord} /> : <Skeleton h="16rem" />}</div>
      </div>
    </section>
  );
}

export function WordCard({ d, onPick }: { d: WordDetail; onPick?: (w: string) => void }) {
  return (
    <article className="panel word-card" aria-labelledby="wc-h">
      <p className="wc-word" lang="hi" id="wc-h">{d.word}</p>
      {d.in_corpus ? (
        <dl className="kv wc-kv">
          <dt>Rank</dt><dd>{int(d.rank)}</dd>
          <dt>Frequency</dt><dd>{int(d.frequency)}</dd>
          <dt>Share of all words</dt><dd>{pct(d.share, 3)}</dd>
          <dt>Words up to this rank cover</dt><dd>{pct(d.cumulative ?? 0, 1)}</dd>
        </dl>
      ) : <p className="small">Not in the corpus: none of the six sources uses this spelling.</p>}
      <p className="field-label" style={{ marginTop: "var(--s3)" }}>{d.akshara_count} akshara{d.akshara_count === 1 ? "" : "s"}, {d.codepoints.length} code points</p>
      <div className="akshara-row" lang="hi">{d.aksharas.map((a, i) => <span className="akshara" key={i}>{a}</span>)}</div>
      <div className="codepoint-row">{d.codepoints.map((c, i) => <span className="cp" key={i} title={c.name}><span className="cp-char" lang="hi"><CpGlyph c={c} /></span><span className="cp-code">{c.code}</span></span>)}</div>
      <p className="field-label" style={{ marginTop: "var(--s3)" }}>Other spellings in the corpus</p>
      {d.variants.length ? (
        <ul className="term-list">{d.variants.map((v) => (
          <li key={v.word} lang="hi">{onPick ? <button type="button" className="linklike" onClick={() => onPick(v.word)}>{v.word}</button> : v.word}<span className="w">{int(v.frequency)}</span></li>
        ))}</ul>
      ) : <p className="small muted">None: no other spelling differs only in nukta, chandrabindu, nasal or य.</p>}
      <p className="xs muted" style={{ marginTop: "var(--s3)" }}>Spellings are grouped by <code>hindi_corpus.variants.canonical</code>. More on the <Link to="/lengths">Lengths and variants</Link> station.</p>
    </article>
  );
}

/** One code point drawn on its own: a vowel sign, nukta or virama sits on a dotted circle (the
    typographic convention for a combining mark); an invisible character is shown as a named tag. */
function CpGlyph({ c }: { c: { char: string; code: string } }) {
  const cp = c.char.codePointAt(0) ?? 0;
  const invisible: Record<string, string> = { "U+200B": "ZWSP", "U+200C": "ZWNJ", "U+200D": "ZWJ", "U+00A0": "NBSP", "U+FEFF": "BOM", "U+00AD": "SHY", "U+0020": "space" };
  if (invisible[c.code]) return <span className="tag-hidden">{invisible[c.code]}</span>;
  const combining = (cp >= 0x900 && cp <= 0x903) || (cp >= 0x93a && cp <= 0x94f && cp !== 0x93d) || (cp >= 0x951 && cp <= 0x957) || cp === 0x962 || cp === 0x963;
  return <>{combining ? "\u25cc" + c.char : c.char}</>;
}

function decades(max: number) {
  const out = [1];
  while (out[out.length - 1] * 10 <= max) out.push(out[out.length - 1] * 10);
  return out;
}

function Curves({ p }: { p: Json }) {
  const zr = p.raw.zipf_points as [number, number][], zc = p.clean.zipf_points as [number, number][];
  const hr = p.raw.heaps_points as [number, number][], hc = p.clean.heaps_points as [number, number][];
  const maxR = Math.max(...zr.map((x) => x[0])), maxF = Math.max(...zr.map((x) => x[1]));
  const maxN = Math.max(...hr.map((x) => x[0])), maxV = Math.max(...hr.map((x) => x[1]));
  return (
    <div className="grid-2 section">
      <Figure title={<span>Zipf: frequency falls with rank</span>}
        caption={<>On log scales the rank-frequency curve is nearly straight. Slope between ranks 10 and 10,000: clean {signed(p.clean.zipf_slope, 2)}, raw {signed(p.raw.zipf_slope, 2)}.</>}
        table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Rank</th><th className="n">Clean frequency</th><th className="n">Raw frequency</th></tr></thead>
          <tbody>{zc.filter((_, i) => i % 4 === 0).map(([r, f]) => <tr key={r}><td className="n">{int(r)}</td><td className="n">{int(f)}</td><td className="n">{int(zr.find((x) => x[0] >= r)?.[1])}</td></tr>)}</tbody></table></div>}>
        <LineChart ariaLabel="Zipf plot of the corpus, raw and clean" height={300}
          series={[{ name: "raw", points: zr, dashed: true }, { name: "clean", points: zc, finding: true }]}
          x={{ scale: "log", domain: [1, maxR], ticks: decades(maxR), format: (v) => (v >= 1000 ? `${v / 1000}k` : String(v)), label: "rank (log)" }}
          y={{ scale: "log", domain: [1, maxF], ticks: decades(maxF), format: (v) => (v >= 1000 ? `${v / 1000}k` : String(v)), label: "frequency (log)" }} />
      </Figure>
      <Figure title={<span>Heaps: new words never stop</span>}
        caption={<>Distinct words against words read, documents in random order. Fitted V ≈ {dec(p.clean.heaps_K, 1)}·N<sup>{dec(p.clean.heaps_beta, 2)}</sup> for clean words; the raw text grows faster (V ≈ {dec(p.raw.heaps_K, 1)}·N<sup>{dec(p.raw.heaps_beta, 2)}</sup>).</>}
        table={<div className="table-wrap"><table className="timetable"><thead><tr><th className="n">Words read</th><th className="n">Distinct, clean</th></tr></thead>
          <tbody>{hc.filter((_, i) => i % 5 === 0).map(([n, v]) => <tr key={n}><td className="n">{intIN(n)}</td><td className="n">{int(v)}</td></tr>)}</tbody></table></div>}>
        <LineChart ariaLabel="Heaps curve: distinct words against words read, raw and clean" height={300}
          series={[{ name: "raw", points: hr, dashed: true }, { name: "clean", points: hc, finding: true }]}
          x={{ scale: "linear", domain: [0, maxN], ticks: [0, 5e6, 10e6, 15e6, 20e6].filter((t) => t <= maxN), format: (v) => `${v / 1e6} M`, label: "words read" }}
          y={{ scale: "linear", domain: [0, maxV], ticks: [0, 100000, 200000, 300000, 400000].filter((t) => t <= maxV * 1.05), format: (v) => `${v / 1000}k`, label: "distinct words" }} />
      </Figure>
      <div className="legend-inline" style={{ gridColumn: "1 / -1" }}><span className="key"><span className="sw line finding" />clean words</span><span className="key"><span className="sw line dashed" />raw whitespace tokens</span></div>
    </div>
  );
}

function YourText() {
  const [text, setText] = useState("");
  const [res, setRes] = useState<CompareResult | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [samples, setSamples] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => { getJSON<{ id: string; title: string }[]>("/api/samples").then(setSamples).catch(() => {}); }, []);
  const run = (t = text) => {
    if (!t.trim()) return;
    setBusy(true);
    postJSON<CompareResult>("/api/phase1/vocab/compare", { text: t }).then((r) => { setRes(r); setErr(null); }).catch(setErr).finally(() => setBusy(false));
  };
  const loadSample = (id: string) => getJSON<{ text: string }>(`/api/samples/${id}`).then((s) => { setText(s.text); run(s.text); });
  return (
    <section className="section" aria-labelledby="yt-h">
      <div className="section-head">
        <div>
          <h2 id="yt-h">Your text against the corpus</h2>
          <p>How much of your text the corpus’s most frequent words already cover, and which of your words it has never seen: names, new coinages, or spellings no source uses.</p>
        </div>
      </div>
      <form className="panel stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <div className="field">
          <label htmlFor="yt-text">Your Hindi text</label>
          <textarea id="yt-text" lang="hi" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="यहाँ हिन्दी पाठ चिपकाएँ…" />
        </div>
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy || !text.trim()}>{busy ? "Comparing…" : "Compare with the corpus"}</button>
          {samples.map((s) => <button key={s.id} type="button" className="btn" onClick={() => loadSample(s.id)}>Use the {s.title.toLowerCase()} sample</button>)}
        </div>
      </form>
      {err != null && <ErrorNote error={err} title="Could not compare this text" />}
      {res && (
        <div className="grid-2" style={{ marginTop: "var(--s4)" }}>
          <Figure title={<span>Share of your {int(res.tokens)} words covered</span>}
            caption={<>Blue: your text. The corpus figure is how much the same words cover of the corpus itself.</>}
            table={<div className="table-wrap"><table className="timetable"><thead><tr><th>Corpus words</th><th className="n">Your text</th><th className="n">The corpus</th></tr></thead>
              <tbody>{res.tiers.map((t, i) => <tr key={t.top}><th scope="row">{i === res.tiers.length - 1 ? "All" : `Top ${int(t.top)}`}</th><td className="n">{pct(t.share)}</td><td className="n">{pct(t.corpus_share)}</td></tr>)}</tbody></table></div>}>
            <HBars ariaLabel="Share of your text covered by the corpus's top words" max={1} format={(v) => pct(v)} labelWidth="11rem"
              rows={res.tiers.map((t, i) => ({ key: String(t.top), label: i === res.tiers.length - 1 ? `All ${int(t.top)}` : `Top ${int(t.top)}`, sub: `corpus: ${pct(t.corpus_share)}`, value: t.share, finding: true }))} />
          </Figure>
          <div>
            <p className="field-label">Words the corpus has never seen ({int(res.unseen_types)} types, {pct(res.unseen_tokens / res.tokens)} of your words)</p>
            {res.unseen.length ? <ul className="term-list" style={{ marginTop: "var(--s2)" }}>{res.unseen.map((u) => <li key={u.word} lang="hi">{u.word}{u.count > 1 && <span className="w">×{u.count}</span>}</li>)}</ul>
              : <p className="small muted">None: every word of your text is in the corpus.</p>}
            {res.rarest_seen.length > 0 && <>
              <p className="field-label" style={{ marginTop: "var(--s4)" }}>Your rarest words that the corpus does know</p>
              <ul className="term-list" style={{ marginTop: "var(--s2)" }}>{res.rarest_seen.map((u) => <li key={u.word} lang="hi">{u.word}<span className="w">rank {int(u.rank)}</span></li>)}</ul>
            </>}
          </div>
        </div>
      )}
    </section>
  );
}
