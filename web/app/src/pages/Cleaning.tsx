import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NextStation } from "../components/ChapterStrip";
import { DiffText } from "../components/MarkedText";
import { ErrorNote, PageHead, Segmented, Skeleton } from "../components/ui";
import { getJSON, postJSON, type Article, type CleanResult, type Json } from "../lib/api";
import { int, pct } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { useResults } from "../lib/useResults";

/* Phase 1, station 2: the cleaning rules of hindi_corpus.normalize, one at a time, on your text.
   The server runs clean_steps(); the page only shows what each step changed (whole aksharas). */

const ZWJ = "‍";
const NBSP = " ";
/** A hand-made line that trips every rule, plus an English line and a duplicate (to show the line filters). */
export const EVERY_RULE = [
  `होम फ़िल्म समीक्षा “फ़िल्म” अच्छी है।विश्वास है | पोस्${ZWJ}ट देखें:${NBSP}https://bit.ly/x @user &amp; <b>हिन्दी</b> — अंत....,`,
  "Read more stories on our website",
  `होम फ़िल्म समीक्षा “फ़िल्म” अच्छी है।विश्वास है | पोस्${ZWJ}ट देखें:${NBSP}https://bit.ly/x @user &amp; <b>हिन्दी</b> — अंत....,`,
].join("\n");

const LAB_LIMIT = 20_000;   // the lab shows every character of every step; longer texts belong in Analyze

export default function Cleaning() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [source, setSource] = useState("every");
  const [text, setText] = useState(EVERY_RULE);
  const [enabled, setEnabled] = useState<Record<string, boolean> | null>(null);
  const [res, setRes] = useState<CleanResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"all" | "step">("step");
  const [step, setStep] = useState<string | null>(null);
  const deb = useDebounced(text, 300);
  const enabledList = useMemo(() => (enabled ? Object.keys(enabled).filter((k) => enabled[k]) : null), [enabled]);

  useEffect(() => { getJSON<Article[]>("/api/samples-articles").then((a) => setArticles(a.filter((x) => x.source === "web"))).catch(() => {}); }, []);

  useEffect(() => {
    if (!deb.trim() || deb.length > LAB_LIMIT) { if (!deb.trim()) setRes(null); return; }
    const ac = new AbortController();
    setBusy(true);
    postJSON<CleanResult>("/api/phase1/clean", { text: deb, enabled: enabledList }, ac.signal)
      .then((r) => {
        setRes(r); setError(null);
        if (!enabled) setEnabled(Object.fromEntries(r.rules.map((x) => [x.key, true])));
        setStep((s) => s ?? r.rules.find((x) => x.changes > 0)?.key ?? r.rules[0].key);
      })
      .catch((e) => { if (!ac.signal.aborted) setError(e); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [deb, enabledList]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickSource = (v: string) => {
    setSource(v);
    if (v === "every") setText(EVERY_RULE);
    else if (v !== "own") { const a = articles.find((x) => x.id === v); if (a) setText(a.text); }
  };
  const [lastRules, setLastRules] = useState<CleanResult["rules"]>([]);
  useEffect(() => { if (res) setLastRules(res.rules); }, [res]);
  const empty = !text.trim();
  const tooLong = text.length > LAB_LIMIT;
  // with no text, keep the rule names (counts shown as "–") instead of a loading shimmer
  const rules = res?.rules ?? lastRules.map((r) => ({ ...r, changes: 0 }));
  const stepIdx = rules.findIndex((r) => r.key === step);
  const cur = rules[stepIdx];

  return (
    <div className="page">
      <PageHead hi="सफ़ाई प्रयोगशाला: नियम एक-एक करके" title="Cleaning lab"
        lede="Raw web text carries invisible characters, links, a | typed for the danda and punctuation glued to words. Switch each cleaning rule on or off and see exactly what it changes." />

      <div className="grid-lab">
        <aside className="panel lab-rules sticky" aria-labelledby="rules-h">
          <h2 id="rules-h" className="panel-title">The rules, in the order they run</h2>
          {!res && !lastRules.length && <Skeleton h="18rem" />}
          <ol className="rule-list">
            {rules.map((r, i) => (
              <li key={r.key} className={`${r.key === step ? "current" : ""}${r.enabled ? "" : " off"}`}>
                <label className="rule-switch">
                  {/* the switch follows the reader at once; counts follow when the server answers */}
                  <input type="checkbox" checked={enabled ? enabled[r.key] !== false : r.enabled} onChange={(e) => setEnabled((m) => ({ ...(m ?? {}), [r.key]: e.target.checked }))} />
                  <span className="rule-name"><span className="rule-no">{i + 1}</span>{r.label}</span>
                </label>
                <button type="button" className="rule-count linklike" onClick={() => { setStep(r.key); setView("step"); }}
                  aria-label={`${r.label}: ${r.enabled ? `${r.changes} changes` : "off"}. Show this step`}>
                  {!res ? "–" : r.enabled ? (r.changes ? `${int(r.changes)} change${r.changes === 1 ? "" : "s"}` : "no change") : "off"}
                </button>
              </li>
            ))}
          </ol>
          {enabled && (
            <div className="row" style={{ marginTop: "var(--s3)" }}>
              <button type="button" className="btn small" onClick={() => setEnabled(Object.fromEntries(rules.map((x) => [x.key, true])))}>All on</button>
              <button type="button" className="btn small" onClick={() => setEnabled(Object.fromEntries(rules.map((x) => [x.key, false])))}>All off</button>
            </div>
          )}
        </aside>

        <div className="stack">
          <section className="panel" aria-labelledby="lab-in-h">
            <h2 id="lab-in-h" className="panel-title">Text</h2>
            <div className="field">
              <label htmlFor="lab-src">Start from</label>
              <select id="lab-src" value={source} onChange={(e) => pickSource(e.target.value)}>
                <option value="every">A line that breaks every rule (hand-made)</option>
                {articles.length > 0 && (
                  <optgroup label="Unedited web news from data/">
                    {articles.slice(0, 12).map((a) => <option key={a.id} value={a.id}>{a.title} · {a.words} words</option>)}
                  </optgroup>
                )}
                <option value="own">My own text</option>
              </select>
            </div>
            <div className="field" style={{ marginTop: "var(--s3)" }}>
              <label htmlFor="lab-text">Raw text <span className="muted">(one paragraph per line, up to {int(LAB_LIMIT)} characters)</span></label>
              <textarea id="lab-text" lang="hi" rows={4} value={text} spellCheck={false}
                onChange={(e) => { setText(e.target.value); setSource("own"); }} aria-describedby="lab-count" />
              <p id="lab-count" className={`xs ${text.length > LAB_LIMIT ? "over" : "muted"}`}>{int(text.length)} / {int(LAB_LIMIT)} characters{text.length > LAB_LIMIT ? ": too long for the lab; use Analyze your text for long texts" : ""}</p>
            </div>
            {res && (
              <p className="small muted" aria-live="polite" style={{ marginTop: "var(--s2)" }}>
                {int(res.raw_tokens)} raw tokens, {int(res.raw_types)} types → {int(res.clean_tokens)} words, {int(res.clean_types)} types
                {res.lines_total > res.lines_shown ? ` · showing the first ${res.lines_shown} of ${int(res.lines_total)} lines` : ""}{busy ? " · updating…" : ""}
              </p>
            )}
            {res && !res.rules.find((r) => r.key === "invisible")?.enabled && res.lines.some((l) => l.hidden.some((h) => h === "ZWJ" || h === "ZWNJ" || h === "ZWSP")) && (
              <p className="notice small" style={{ marginTop: "var(--s2)" }}>With the zero-width rule off, a joiner left inside a word splits it in two (पोस्‍ट becomes पोस् and ट), so the word count goes up. That is why the rule exists.</p>
            )}
          </section>
          {error != null && <ErrorNote error={error} title="The lab could not clean this text" />}
          {empty && <p className="panel small muted">Type or paste a line above to see each rule work on it, or pick a starting text.</p>}

          {res && (
            <section aria-labelledby="lab-out-h" className={tooLong ? "is-stale-block" : undefined} aria-hidden={tooLong || undefined}>
              <div className="section-head reading-head">
                <h2 id="lab-out-h" style={{ fontSize: "var(--t-lg)" }}>{view === "step" && cur ? `Step ${stepIdx + 1}: ${cur.label}` : "Raw → clean, all steps"}</h2>
                <Segmented label="Show" hideLabel value={view} onChange={setView} options={[{ value: "step", label: "One step" }, { value: "all", label: "All steps" }]} />
              </div>
              {view === "step" && cur && (
                <div className="step-bar">
                  <p className="step-why"><strong>Why:</strong> {cur.why}.{!cur.enabled && " This rule is switched off."}</p>
                  <div className="row">
                    <button type="button" className="btn small" disabled={stepIdx <= 0} onClick={() => setStep(rules[stepIdx - 1].key)}>Previous rule</button>
                    <button type="button" className="btn small" disabled={stepIdx >= rules.length - 1} onClick={() => setStep(rules[stepIdx + 1].key)}>Next rule</button>
                  </div>
                </div>
              )}
              <ol className="lab-lines">
                {res.lines.map((l, i) => {
                  const st = l.steps.find((s) => s.key === step);
                  return (
                    <li key={i} className={`lab-line ${l.status}`}>
                      <p className="lab-line-meta">
                        Line {i + 1}
                        {l.hidden.length > 0 && <> · hidden characters: {l.hidden.join(", ")}</>}
                        {l.status === "dropped_not_hindi" && <> · <strong>dropped: not mostly Hindi</strong></>}
                        {l.status === "dropped_duplicate" && <> · <strong>dropped: same as an earlier line</strong></>}
                        {view === "step" && st && <> · {st.changes ? `${st.changes} change${st.changes === 1 ? "" : "s"} in this step` : "no change in this step"}</>}
                      </p>
                      <div className="lab-text" lang="hi">
                        {view === "all" ? <DiffText ops={l.diff} by="cleaning" />
                          : st?.diff ? <DiffText ops={st.diff} by={cur?.label ?? "this step"} />
                          : <span className="muted-text">{l.raw && stepText(l, stepIdx)}</span>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <p className="xs muted">Struck through: removed. Underlined: written instead. Hidden characters and deleted spaces are shown as small tags. Lines that are dropped are still cleaned, to show why.</p>
            </section>
          )}
        </div>
      </div>

      {res && <SameWord res={res} />}
      {res && <NoiseCompare res={res} />}
      <NextStation path="/cleaning" note="split the clean text into sentences" />
    </div>
  );
}

/** Text of a line as it stands before step `idx` (shown when the step changes nothing on that line). */
function stepText(l: CleanResult["lines"][number], idx: number) {
  // the last earlier step that changed this line has the current text as its "after" side
  for (let k = idx - 1; k >= 0; k--) {
    const d = l.steps[k].diff;
    if (d) return d.filter((o) => o.op !== "delete").map((o) => o.text).join("");
  }
  return l.raw;
}

function SameWord({ res }: { res: CleanResult }) {
  const { data } = useResults();
  const corpus = data?.phase1?.noise_categories?.punct_attached as Json | undefined;
  return (
    <section className="section" aria-labelledby="same-h">
      <div className="section-head">
        <div>
          <h2 id="same-h">Why है। and है are different words before cleaning</h2>
          <p>A computer splitting on spaces compares strings, not words: “है।” has one more character than “है”, so it is counted as a separate word type. Cleaning puts a space between a word and its punctuation, so all of them become one word, है.</p>
        </div>
      </div>
      {res.same_word.length > 0 ? (
        <div className="table-wrap">
          <table className="timetable">
            <thead><tr><th>Word</th><th>Different raw “words” in your text</th><th className="n">Raw types</th></tr></thead>
            <tbody>{res.same_word.map((g) => (
              <tr key={g.word}><th scope="row" lang="hi" className="hi">{g.word}</th>
                <td lang="hi" className="hi">{g.spellings.map(([s, n]) => <span className="raw-token" key={s}>{s}<span className="xs muted"> ×{n}</span></span>)}</td>
                <td className="n">{g.spellings.length}</td></tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <p className="small muted">Your text has no word that appears both with and without punctuation attached.
          {corpus && <> In the full corpus, {int(corpus.types)} raw types are words with punctuation or digits attached, such as <span lang="hi">{(corpus.examples as [string, number][]).slice(0, 4).map(([w]) => w).join("  ")}</span>.</>}</p>
      )}
    </section>
  );
}

function NoiseCompare({ res }: { res: CleanResult }) {
  const { data } = useResults();
  const corpus = data?.phase1?.noise_categories as Record<string, Json> | undefined;
  const [unit, setUnit] = useState<"types" | "tokens">("types");
  const mine = Object.fromEntries(res.noise.map((n) => [n.kind, n]));
  const kinds = corpus ? Object.keys(corpus) : res.noise.map((n) => n.kind);
  const tot = (rows: Json[]) => rows.reduce((a, x) => a + x[unit], 0) || 1;
  const myTot = tot(res.noise), cTot = corpus ? tot(Object.values(corpus)) : 1;
  return (
    <section className="section" aria-labelledby="noise-h">
      <div className="section-head">
        <div>
          <h2 id="noise-h">What the raw tokens are: your text and the corpus</h2>
          <p>Each whitespace token sorted by what it is, using the same rules as the corpus build. Gold: your text; grey: all {corpus ? "six sources" : "sources"}.</p>
        </div>
        <Segmented label="Count" value={unit} onChange={setUnit} options={[{ value: "types", label: "Types" }, { value: "tokens", label: "Tokens" }]} />
      </div>
      <div className="table-wrap">
        <table className="timetable compare-table">
          <thead><tr><th>Kind of raw token</th><th>Your text</th><th>Corpus</th><th>Examples in your text</th></tr></thead>
          <tbody>
            {kinds.map((k) => {
              const m = mine[k];
              const a = m ? m[unit] / myTot : 0;
              const b = corpus?.[k] ? corpus[k][unit] / cTot : 0;
              return (
                <tr key={k} className={k === "devanagari_word" ? "is-finding" : undefined}>
                  <th scope="row">{m?.label ?? corpus?.[k]?.label ?? k}</th>
                  <td><span className="bar-cell"><span className="mini-track"><span className="mini-bar finding" style={{ width: `${a * 100}%` }} /></span><span className="num">{pct(a)}</span></span>
                    <span className="xs muted bar-count">{int(m?.[unit] ?? 0)} {(m?.[unit] ?? 0) === 1 ? unit.slice(0, -1) : unit}</span></td>
                  <td><span className="bar-cell"><span className="mini-track"><span className="mini-bar" style={{ width: `${b * 100}%` }} /></span><span className="num">{pct(b)}</span></span></td>
                  <td className="hi small" lang="hi">{m?.examples.slice(0, 4).map(([w]) => w).join("   ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small" style={{ marginTop: "var(--s3)" }}>The corpus-wide picture and where every raw token went are on the <Link to="/corpus">Corpus</Link> station.</p>
    </section>
  );
}
