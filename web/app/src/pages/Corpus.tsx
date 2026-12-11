import { useState } from "react";
import { Link } from "react-router-dom";
import { HBars } from "../charts/HBars";
import { Waterfall, type WaterfallRow } from "../charts/Waterfall";
import { NextStation } from "../components/ChapterStrip";
import { ErrorNote, Figure, PageHead, Segmented, Skeleton } from "../components/ui";
import type { Json } from "../lib/api";
import { compact, int, pct } from "../lib/format";
import { useResults } from "../lib/useResults";

/* Phase 1, station 1: where the text came from, how it was checked, and where 22.4 M raw tokens went.
   Every number is read from the Phase 1 snapshot (web/api/data/phase1_corpus.json). */

export default function Corpus() {
  const { data, error, loading } = useResults();
  const p = data?.phase1;
  return (
    <div className="page">
      <PageHead hi="कॉर्पस: छह सार्वजनिक स्रोत" title="Corpus"
        lede={p ? <>{int(p.documents_total)} documents from six public Hindi sources: {compact(p.raw.tokens)} raw tokens in, {compact(p.clean.tokens)} clean words out. Each source was converted to plain UTF-8 text, then cleaned and de-duplicated.</> : undefined} />
      {loading && <Skeleton h="20rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the corpus figures" />}
      {p && (
        <>
          <Funnel p={p} />
          <Sources p={p} />
          <RawWords p={p} />
          <Formats p={p} />
          <NextStation path="/corpus" note="clean a text yourself" />
        </>
      )}
    </div>
  );
}

const ORDER = ["bbc_news", "oneindia_boom", "bhaskar_news", "movie_reviews", "hdtb_treebank", "literature"];

function Sources({ p }: { p: Json }) {
  const src = ORDER.map((id) => (p.sources as Json[]).find((s) => s.id === id)).filter(Boolean) as Json[];
  const totalClean = p.clean.tokens as number;
  return (
    <section className="section" aria-labelledby="src-h">
      <div className="section-head">
        <div>
          <h2 id="src-h">The six sources</h2>
          <p>News, web news and fact-checks, film reviews, a treebank and literature: enough genres that a word count is not one newsroom’s habit. Kept documents are what survived de-duplication.</p>
        </div>
      </div>
      <div className="source-board" role="list">
        {src.map((s) => (
          <article className="source-card" role="listitem" key={s.id} aria-labelledby={`sc-${s.id}`}>
            <header>
              <h3 id={`sc-${s.id}`}>{s.name}</h3>
              <p className="sc-genre">{s.genre}</p>
            </header>
            <dl className="sc-facts">
              <div><dt>Format</dt><dd>{s.format}</dd></div>
              <div><dt>Licence</dt><dd>{s.licence}</dd></div>
              <div><dt>Documents</dt><dd className="num">{int(s.documents_in)} <span className="muted">→ {int(s.documents_out)} kept</span></dd></div>
              <div><dt>Tokens</dt><dd className="num">{compact(s.raw_tokens)} raw <span className="muted">→</span> {compact(s.clean_tokens)} words</dd></div>
              <div><dt>Sentences</dt><dd className="num">{int(s.sentences)}{s.presegmented && <span className="muted"> (one per line already)</span>}</dd></div>
            </dl>
            <div className="sc-share">
              <span className="sc-share-val">{pct(s.clean_tokens / totalClean)} of the clean corpus</span>
              <span className="sc-share-track" aria-hidden="true"><span className="sc-share-bar" style={{ width: `${(s.clean_tokens / totalClean) * 100}%` }} /></span>
            </div>
            <a className="sc-repo small" href={s.repo} target="_blank" rel="noreferrer">Source repository</a>
          </article>
        ))}
      </div>
      <details className="figure" style={{ marginTop: "var(--s4)" }}>
        <summary>Show the six sources as one table</summary>
        <div className="table-wrap" style={{ marginTop: "var(--s3)" }}>
          <table className="timetable">
            <thead><tr><th>Source</th><th>Genre</th><th className="n">Documents</th><th className="n">Kept</th><th className="n">Raw tokens</th><th className="n">Raw types</th><th className="n">Clean words</th><th className="n">Clean types</th><th className="n">Sentences</th></tr></thead>
            <tbody>
              {src.map((s) => (
                <tr key={s.id}><th scope="row">{s.name}</th><td>{s.genre}</td><td className="n">{int(s.documents_in)}</td><td className="n">{int(s.documents_out)}</td>
                  <td className="n">{int(s.raw_tokens)}</td><td className="n">{int(s.raw_types)}</td><td className="n">{int(s.clean_tokens)}</td><td className="n">{int(s.clean_types)}</td><td className="n">{int(s.sentences)}</td></tr>
              ))}
              <tr className="total"><th scope="row">All sources</th><td /><td className="n">{int(p.documents_total)}</td><td className="n">{int(src.reduce((a, s) => a + s.documents_out, 0))}</td>
                <td className="n">{int(p.raw.tokens)}</td><td className="n">{int(p.raw.types)}</td><td className="n">{int(p.clean.tokens)}</td><td className="n">{int(p.clean.types)}</td><td className="n">{int(p.sentences_total)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="xs muted" style={{ marginTop: "var(--s2)" }}>Types are counted per source; the corpus total is smaller than their sum because sources share words.</p>
      </details>
    </section>
  );
}

function yesNo(ok: boolean, yes: string, no: string) {
  return <span className={ok ? "check-ok" : "check-bad"}>{ok ? yes : no}</span>;
}

function Formats({ p }: { p: Json }) {
  const fc = p.format_checks as Record<string, Json>;
  const names = Object.fromEntries((p.sources as Json[]).map((s) => [s.id, s.name]));
  return (
    <section className="section" aria-labelledby="fmt-h">
      <Figure level={2} title={<span id="fmt-h">Format checks: from CSV, Excel and CoNLL-U to plain UTF-8</span>}
        caption={<>The checks <code>file</code>, <code>iconv</code> and <code>dos2unix</code> would make, run on every source file: is it valid UTF-8, does it start with a byte-order mark, does it use Windows line ends (CR LF)? Extraction writes one paragraph per line, a blank line between documents, UTF-8 without BOM and LF line ends.</>}>
        <div className="table-wrap">
          <table className="timetable format-table">
            <thead><tr><th>Source and file</th><th>Kind</th><th className="n">Size</th><th>UTF-8</th><th>BOM</th><th className="n">CR LF lines</th><th>Extracted text</th></tr></thead>
            <tbody>
              {ORDER.filter((id) => fc[id]).flatMap((id) => {
                const x = fc[id];
                return (x.source_files as Json[]).map((f, i) => (
                  <tr key={id + f.name}>
                    <th scope="row">{i === 0 && <span className="fmt-src">{names[id]}</span>}<span className="fmt-file">{f.name}</span></th>
                    <td>{f.kind}</td>
                    <td className="n">{(f.bytes / 1e6).toFixed(1)} MB</td>
                    <td>{yesNo(f.utf8_valid, "valid", `${int(f.invalid_sequences)} bad bytes`)}</td>
                    <td>{f.bom ? (typeof f.bom === "number" ? `${f.bom} files` : "yes") : "none"}</td>
                    <td className="n">{int(f.crlf_lines)}{f.files_with_crlf ? <span className="muted"> in {f.files_with_crlf} file{f.files_with_crlf === 1 ? "" : "s"}</span> : null}</td>
                    {i === 0 && (
                      <td rowSpan={x.source_files.length}>
                        {yesNo(x.extracted.utf8_valid && !x.extracted.bom && x.extracted.crlf_lines === 0, "UTF-8, LF, no BOM", "needs fixing")}
                        <span className="xs muted fmt-lines">{int(x.extracted.lines)} lines, {(x.extracted.bytes / 1e6).toFixed(1)} MB</span>
                      </td>
                    )}
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      </Figure>
    </section>
  );
}

function Funnel({ p }: { p: Json }) {
  const acct = p.token_accounting as Record<string, Record<string, number>>;
  const [scope, setScope] = useState<string>("all");
  const pick = (k: string) => (scope === "all" ? Object.values(acct).reduce((a, x) => a + (x[k] ?? 0), 0) : acct[scope]?.[k] ?? 0);
  const raw = pick("raw_tokens"), kept = pick("kept_raw_tokens"), clean = pick("clean_word_tokens");
  const steps: [string, string, string][] = [
    ["not_hindi", "Lines that are not Hindi", "English captions, other scripts, menus"],
    ["spaces_missing", "Lines with lost spaces", "a 16-akshara “word” is several words glued together"],
    ["duplicate_documents", "Exact duplicate documents", "the same article scraped twice"],
    ["near_duplicate_documents", "Near-duplicate documents", "half or more of its long paragraphs seen before"],
    ["boilerplate", "Boilerplate paragraphs", "short lines repeated five or more times: bylines, prompts"],
    ["duplicate_paragraphs", "Repeated paragraphs", "inside the kept documents"],
  ];
  const removed = steps.map(([k]) => pick(k));
  const big = removed.indexOf(Math.max(...removed));
  const rows: WaterfallRow[] = [
    { kind: "total", key: "raw", label: "Raw text", sub: "whitespace tokens", value: raw, display: int(raw) },
    ...steps.map(([k, label, sub], i) => ({ kind: "step" as const, key: k, label, sub, value: removed[i], display: int(removed[i]), finding: i === big && removed[i] > 0 })),
    { kind: "total", key: "kept", label: "Kept text", sub: "whitespace tokens in kept paragraphs", value: kept, display: int(kept) },
    { kind: "step", key: "noise", label: "Not words", sub: "numbers, English, URLs, punctuation; net of words split apart", value: Math.max(0, kept - clean), display: int(kept - clean) },
    { kind: "total", key: "clean", label: "Clean words", sub: "Devanagari word tokens", value: clean, display: int(clean) },
  ];
  const names = Object.fromEntries((p.sources as Json[]).map((s) => [s.id, s.name]));
  const dupShare = (id: string) => (acct[id].duplicate_documents + acct[id].near_duplicate_documents) / acct[id].raw_tokens;
  const worst = ORDER.reduce((a, id) => (dupShare(id) > dupShare(a) ? id : a), ORDER[0]);
  return (
    <section className="section" aria-labelledby="funnel-h">
      <Figure level={2} title={<span id="funnel-h">From {compact(p.raw.tokens)} raw tokens to {compact(p.clean.tokens)} words</span>}
        caption={<>Every raw whitespace token is accounted for, step by step, in the order the build runs. The largest loss is duplication: in {names[worst]}, {pct(dupShare(worst), 0)} of the raw tokens were in documents seen before.</>}
        controls={
          <div className="field">
            <label htmlFor="funnel-src" className="field-label" style={{ fontSize: "var(--t-xs)" }}>Source</label>
            <select id="funnel-src" value={scope} onChange={(e) => setScope(e.target.value)} style={{ minWidth: "15rem" }}>
              <option value="all">All six sources</option>
              {ORDER.map((id) => <option key={id} value={id}>{names[id]}</option>)}
            </select>
          </div>
        }
        note={<span>Bars hang from the running total; totals start at zero. Duplicates are removed across sources, in the order listed above, so a later source loses its copies of earlier ones.</span>}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th>Step</th><th>Why</th><th className="n">Tokens</th><th className="n">Share of raw</th></tr></thead>
            <tbody>
              {rows.map((r) => <tr key={r.key} className={r.kind === "total" ? "total" : undefined}><th scope="row">{r.kind === "step" ? "− " : ""}{r.label}</th><td className="small">{r.sub}</td><td className="n">{r.display}</td><td className="n">{pct(r.value / raw)}</td></tr>)}
            </tbody>
          </table></div>
        }>
        <Waterfall rows={rows} ariaLabel={`Raw tokens to clean words, ${scope === "all" ? "all sources" : names[scope]}`} />
      </Figure>
    </section>
  );
}

function RawWords({ p }: { p: Json }) {
  const n = p.noise_categories as Record<string, Json>;
  const totalTypes = Object.values(n).reduce((a, x) => a + x.types, 0);
  const [unit, setUnit] = useState<"types" | "tokens">("types");
  const total = unit === "types" ? totalTypes : Object.values(n).reduce((a, x) => a + x.tokens, 0);
  const rows = Object.entries(n).map(([k, x]) => ({
    key: k, label: x.label, value: x[unit] / total, finding: k === "devanagari_word",
    sub: <span lang="hi">{(x.examples as [string, number][]).slice(0, 4).map(([w]) => w).join("   ")}</span>,
  }));
  const words = n.devanagari_word;
  return (
    <section className="section" aria-labelledby="raw-h">
      <Figure level={2} title={<span id="raw-h">Measured before cleaning: what a whitespace split calls a “word”</span>}
        caption={<>Splitting raw text on spaces gives {int(p.raw.types)} different “types”, but only {pct(words.types / totalTypes, 0)} of them are clean Hindi words. The rest are the same words with punctuation attached (है। and है are two types), numbers, English, links and words carrying invisible characters. <Link to="/cleaning">The cleaning lab</Link> shows each rule on your own text.</>}
        controls={<Segmented label="Count" value={unit} onChange={setUnit} options={[{ value: "types", label: "Types" }, { value: "tokens", label: "Tokens" }]} />}
        table={
          <div className="table-wrap"><table className="timetable">
            <thead><tr><th>Kind of raw token</th><th className="n">Types</th><th className="n">Tokens</th><th>Most frequent</th></tr></thead>
            <tbody>{Object.entries(n).map(([k, x]) => (
              <tr key={k} className={k === "devanagari_word" ? "is-finding" : undefined}><th scope="row">{x.label}</th><td className="n">{int(x.types)}</td><td className="n">{int(x.tokens)}</td>
                <td className="hi small" lang="hi">{(x.examples as [string, number][]).slice(0, 6).map(([w]) => w).join("   ")}</td></tr>
            ))}</tbody>
          </table></div>
        }>
        <HBars ariaLabel={`Raw tokens by kind, share of ${unit}`} rows={rows} max={Math.max(...rows.map((r) => r.value))} format={(v) => pct(v)} labelWidth="17rem" />
      </Figure>
    </section>
  );
}
