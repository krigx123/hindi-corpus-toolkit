import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { HBars, type HBarRow } from "../charts/HBars";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, PageHead, Skeleton } from "../components/ui";
import { postJSON, type Decision, type Json, type SegPara, type SegmentResult } from "../lib/api";
import { int } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { useResults } from "../lib/useResults";

/* Phase 1, station 3: hindi_corpus.segment, explained. The server reports every decision
   (segment_explained); markers sit after whole tokens, so they never split an akshara. */

const GALLERY: { label: string; text: string }[] = [
  { label: "Title: डॉ.", text: "डॉ. राम ने मरीज़ को देखा। फिर वे घर लौट गए।" },
  { label: "Initials: एस. के.", text: "एस. के. सिंह ने कहा कि बैठक कल होगी। सब सहमत थे." },
  { label: "Decimal: 3.5", text: "सरकार ने 3.5 करोड़ रुपये दिए। काम अगले साल पूरा होगा।" },
  { label: "Quotes and !", text: "उन्होंने कहा, \"हम जीतेंगे!\" और सभा समाप्त हुई।" },
  { label: "| as danda", text: "पहला वाक्य यहाँ है | दूसरा वाक्य यहाँ है" },
  { label: "Headline, no punctuation", text: "प्रधानमंत्री आज दिल्ली में बैठक करेंगे" },
  { label: "Ellipsis", text: "बात तो सही है... पर अभी नहीं। कल देखेंगे।" },
  { label: "English abbreviations", text: "Dr. Singh और U.S. के अधिकारी 2.5 घंटे बात करते रहे। अंत में समझौता हुआ!" },
  { label: "Full stop as danda", text: "मौसम अच्छा था. लोग बाहर निकले. बाज़ार भरे रहे." },
];
const START = "डॉ. एस. के. सिंह ने 3.5 करोड़ दिए। उन्होंने कहा, \"काम पूरा होगा!\" क्या यह सही है? बात तो ठीक है... पर देखना होगा.";

export default function Sentences() {
  const [text, setText] = useState(START);
  const [clean, setClean] = useState(true);
  const [res, setRes] = useState<SegmentResult | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<{ p: number; d: number } | null>(null);
  const deb = useDebounced(text, 250);
  useEffect(() => {
    if (!deb.trim()) { setRes(null); return; }
    const ac = new AbortController();
    setBusy(true);
    postJSON<SegmentResult>("/api/phase1/segment", { text: deb, clean }, ac.signal)
      .then((r) => { setRes(r); setErr(null); setSel(null); })
      .catch((e) => { if (!ac.signal.aborted) setErr(e); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [deb, clean]);
  const selected = sel && res ? res.paragraphs[sel.p]?.decisions[sel.d] : null;

  return (
    <div className="page">
      <PageHead hi="वाक्य-विभाजन: हर फ़ैसले का कारण" title="Sentence splitter"
        lede="Hindi ends sentences with the danda । but web text also uses the full stop, which appears inside डॉ., एस. के. and 3.5 too. Every possible break below shows the rule that decided it." />

      <section className="panel" aria-labelledby="seg-in-h">
        <h2 id="seg-in-h" className="panel-title">Text</h2>
        <div className="field">
          <label htmlFor="seg-text">Hindi text <span className="muted">(one paragraph per line)</span></label>
          <textarea id="seg-text" lang="hi" rows={3} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="gallery" role="group" aria-labelledby="gal-h">
          <p className="field-label" id="gal-h">Tricky cases</p>
          <div className="headline-chips">
            {GALLERY.map((g) => (
              <button key={g.label} type="button" className="chip" aria-pressed={text === g.text} onClick={() => setText(g.text)}>{g.label}</button>
            ))}
          </div>
        </div>
        <label className="check" style={{ marginTop: "var(--s3)" }}>
          <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />
          Clean each line first, as the corpus build does (turns a | after Hindi into ।)
        </label>
      </section>
      {err != null && <ErrorNote error={err} title="The splitter could not read this text" />}

      {res ? (
        <section className="section" aria-labelledby="seg-out-h" style={{ opacity: busy ? 0.75 : 1 }}>
          <h2 id="seg-out-h" className="visually-hidden">Sentence boundaries</h2>
          <div className="seg-compare">
            <div className="seg-col">
              <p className="seg-col-head"><strong>Our splitter</strong> <span className="num">{res.sentences} sentence{res.sentences === 1 ? "" : "s"}</span></p>
              {res.paragraphs.map((p, pi) => (
                <p className="seg-text" lang="hi" key={pi}>
                  <Marked p={p} pi={pi} sel={sel} onSel={setSel} />
                </p>
              ))}
            </div>
            <div className="seg-col naive">
              <p className="seg-col-head"><strong>Naive split</strong> <span className="muted">(after every । ? ! . followed by a space)</span> <span className="num">{res.naive_sentences} sentence{res.naive_sentences === 1 ? "" : "s"}</span></p>
              {res.paragraphs.map((p, pi) => <p className="seg-text" lang="hi" key={pi}><Naive p={p} /></p>)}
            </div>
          </div>
          <div className="rule-panel" aria-live="polite">
            {selected ? (
              <p><span className={`seg-mark ${selected.boundary ? "yes" : "no"} static`} aria-hidden="true" />
                <strong lang="hi">{selected.token}</strong>: {selected.explanation}.</p>
            ) : (
              <p className="muted">Select a marker under “Our splitter” to see which rule decided it. A filled bar ends a sentence; an open bar is a full stop that does not.</p>
            )}
          </div>
          <div className="seg-legend legend-inline">
            <span className="key"><span className="seg-mark yes static" aria-hidden="true" />sentence ends here</span>
            <span className="key"><span className="seg-mark no static" aria-hidden="true" />full stop, not an end</span>
            <span className="key"><span className="seg-mark naive static" aria-hidden="true" />naive break</span>
          </div>
          <SentenceLists res={res} />
        </section>
      ) : text.trim() ? <Skeleton h="10rem" /> : null}

      <Evaluation />
      <NextStation path="/sentences" note="count the words" />
    </div>
  );
}

function Marked({ p, pi, sel, onSel }: { p: SegPara; pi: number; sel: { p: number; d: number } | null; onSel: (s: { p: number; d: number }) => void }) {
  const parts: ReactNode[] = [];
  let at = 0;
  p.decisions.forEach((d: Decision, di) => {
    parts.push(<Fragment key={`t${di}`}>{p.text.slice(at, d.end)}</Fragment>);
    const on = sel?.p === pi && sel.d === di;
    parts.push(
      <button key={`m${di}`} type="button" className={`seg-hit seg-mark ${d.boundary ? "yes" : "no"}${on ? " on" : ""}`}
        aria-label={`${d.token}: ${d.explanation}`} title={d.explanation} aria-pressed={on}
        onClick={() => onSel({ p: pi, d: di })} onFocus={() => onSel({ p: pi, d: di })}><span className="seg-bar" /></button>,
    );
    at = d.end;
  });
  parts.push(<Fragment key="end">{p.text.slice(at)}</Fragment>);
  const last = p.decisions[p.decisions.length - 1];
  if (!(last && last.boundary && last.end >= p.text.trimEnd().length)) {   // the paragraph end is always a sentence end
    parts.push(<span key="pe" className="seg-mark yes end static" title="end of the paragraph always ends a sentence" aria-label="end of paragraph: sentence ends" role="img" />);
  }
  return <>{parts}</>;
}

function Naive({ p }: { p: SegPara }) {
  const parts: ReactNode[] = [];
  let at = 0;
  p.naive_breaks.forEach((b, i) => {
    parts.push(<Fragment key={`t${i}`}>{p.text.slice(at, b)}</Fragment>);
    parts.push(<span key={`m${i}`} className="seg-mark naive static" role="img" aria-label="naive break" />);
    at = b;
  });
  parts.push(<Fragment key="end">{p.text.slice(at)}</Fragment>);
  return <>{parts}</>;
}

function SentenceLists({ res }: { res: SegmentResult }) {
  const ours = res.paragraphs.flatMap((p) => p.sentences);
  const naive = res.paragraphs.flatMap((p) => p.naive_sentences);
  return (
    <details className="figure" style={{ marginTop: "var(--s4)" }}>
      <summary>Show both lists of sentences</summary>
      <div className="seg-compare" style={{ marginTop: "var(--s3)" }}>
        <ol className="sentences-list" lang="hi">{ours.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <ol className="sentences-list naive" lang="hi">{naive.map((s, i) => <li key={i} className={ours.includes(s) ? undefined : "differs"}>{s}</li>)}</ol>
      </div>
    </details>
  );
}

function Evaluation() {
  const { data } = useResults();
  const p1 = data?.phase1 as Json | undefined;
  if (!p1) return null;
  const ev = p1.segmenter_eval;
  const rows: HBarRow[] = (["precision", "recall", "f1"] as const).flatMap((m) => [
    { key: `${m}-o`, label: m === "f1" ? "F1" : m[0].toUpperCase() + m.slice(1), sub: "our splitter", value: ev.segmenter[m], finding: true },
    { key: `${m}-n`, label: "", sub: "naive split", value: ev.naive_baseline[m] },
  ]);
  const seg = p1.segmentation;
  const errors = (p1.segmenter_errors ?? []) as { gold: string[]; predicted: string[]; kind: string }[];
  return (
    <>
      <section className="section" aria-labelledby="eval-h">
        <Figure level={2} title={<span id="eval-h">Tested against the treebank’s gold sentences</span>}
          caption={<>The Hindi Dependency Treebank marks every sentence by hand. Its {int(ev.segmenter.gold)} sentences were glued back into paragraphs of eight, cleaned, and split again. A predicted sentence counts as correct only if it matches a gold sentence exactly. Our splitter: F1 {ev.segmenter.f1.toFixed(4)}; the naive split: {ev.naive_baseline.f1.toFixed(4)}, because it breaks after every abbreviation and initial.</>}
          note={<span>Scores from 0 to 1. Precision: share of predicted sentences that are right. Recall: share of gold sentences found. The corpus keeps {int(p1.sentences_per_source?.hdtb_treebank)} of the {int(ev.segmenter.gold)} treebank sentences, because repeated sentences are removed.</span>}
          table={
            <div className="table-wrap"><table className="timetable">
              <thead><tr><th>Splitter</th><th className="n">Precision</th><th className="n">Recall</th><th className="n">F1</th><th className="n">Sentences predicted</th><th className="n">Gold sentences</th></tr></thead>
              <tbody>
                <tr className="is-finding"><th scope="row">Our splitter</th><td className="n">{ev.segmenter.precision.toFixed(4)}</td><td className="n">{ev.segmenter.recall.toFixed(4)}</td><td className="n">{ev.segmenter.f1.toFixed(4)}</td><td className="n">{int(ev.segmenter.predicted)}</td><td className="n">{int(ev.segmenter.gold)}</td></tr>
                <tr><th scope="row">Naive split</th><td className="n">{ev.naive_baseline.precision.toFixed(4)}</td><td className="n">{ev.naive_baseline.recall.toFixed(4)}</td><td className="n">{ev.naive_baseline.f1.toFixed(4)}</td><td className="n">{int(ev.naive_baseline.predicted)}</td><td className="n">{int(ev.naive_baseline.gold)}</td></tr>
              </tbody>
            </table></div>
          }>
          <div className="legend-inline" style={{ marginBottom: "var(--s3)" }}>
            <span className="key"><span className="sw finding" />our splitter</span>
            <span className="key"><span className="sw context" />naive split</span>
          </div>
          <HBars ariaLabel="Precision, recall and F1 of our splitter and the naive split" rows={rows} max={1} format={(v) => v.toFixed(4)} labelWidth="12rem"
            ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormat={(v) => v.toFixed(2)} />
        </Figure>
      </section>

      {errors.length > 0 && (
        <section className="section" aria-labelledby="err-h">
          <div className="section-head">
            <div>
              <h2 id="err-h">Where it still goes wrong</h2>
              <p>Real paragraphs from the evaluation where our sentences differ from the gold ones. A missed break is usually a sentence that ends with an abbreviation-like word; an extra break is a full stop the treebank keeps inside a sentence.</p>
            </div>
          </div>
          <div className="error-cases">
            {errors.slice(0, 4).map((e, i) => (
              <article key={i} className="error-case">
                <p className="error-kind">{e.kind}</p>
                <div className="seg-compare">
                  <ErrorSide title="Gold" list={e.gold} other={e.predicted} />
                  <ErrorSide title="Ours" list={e.predicted} other={e.gold} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="section" aria-labelledby="corp-seg-h">
        <div className="section-head">
          <div>
            <h2 id="corp-seg-h">On the whole corpus</h2>
            <p>{int(p1.sentences_total)} sentences after removing {int(seg.sentences_duplicate_removed)} repeated sentences of four or more words. Literature and the treebank already have one sentence per line. {int(seg.unpunctuated_paragraphs)} long paragraphs with no punctuation at all (stripped upstream) cannot be split by rule and are set aside. Lengths are on the <Link to="/lengths">Lengths</Link> station.</p>
          </div>
        </div>
      </section>
    </>
  );
}

/** The sentences around the disagreement only (one sentence of context each side); the rest is counted. */
function ErrorSide({ title, list, other }: { title: string; list: string[]; other: string[] }) {
  const bad = list.map((x, k) => (other.includes(x) ? -1 : k)).filter((k) => k >= 0);
  const from = Math.max(0, (bad[0] ?? 0) - 1), to = Math.min(list.length, (bad[bad.length - 1] ?? 0) + 2);
  return (
    <div>
      <p className="seg-col-head">{title}: {list.length} sentences{from > 0 || to < list.length ? `, showing ${to - from}` : ""}</p>
      <ol className="sentences-list" lang="hi" start={from + 1}>
        {list.slice(from, to).map((x, k) => <li key={k} className={other.includes(x) ? undefined : "differs"}>{x}</li>)}
      </ol>
    </div>
  );
}
