import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ErrorNote, Icon, Skeleton } from "../components/ui";
import { getJSON, type CodePoint, type Json } from "../lib/api";
import { compact, dec, int, pct, signed } from "../lib/format";
import { useResults } from "../lib/useResults";
import { MODEL_NAMES } from "../lib/models";
import { CHAPTERS } from "../lib/routes";

const STATION_NAME: Record<string, string> = Object.fromEntries(CHAPTERS.flatMap((c) => c.stations.map((x) => [x.to, x.label])));

/* The project's story: a hero word split into aksharas by the toolkit, then three Phase 1 stations
   and three Phase 2 stations, each hanging from its chapter's bar. Every figure is read from /api/results. */

type Station = {
  id: string; phase: 1 | 2; interchange?: boolean;
  title: string; hi: string; figure: ReactNode; unit?: string; text: ReactNode; to: string; go: string;
  /** the chapter-strip stations this stop stands for (same names as the strip, from lib/routes) */
  covers: string[];
};

const HERO = "न्यूज़रूम";
type Split = { aksharas: string[]; akshara_count: number; codepoints: CodePoint[] };

export default function Overview() {
  const { data, error, loading } = useResults();
  const [split, setSplit] = useState<Split | null>(null);
  // the hero word is split by the toolkit itself (hindi_corpus.tokenize.split_aksharas), not by the browser
  useEffect(() => {
    const ac = new AbortController();
    getJSON<Split>(`/api/phase1/aksharas/${encodeURIComponent(HERO)}`, ac.signal).then(setSplit).catch(() => {});
    return () => ac.abort();
  }, []);
  return (
    <div className="page overview">
      <header className="hero">
        <div className="hero-hang">
          <p className="hero-word" lang="hi">{HERO}</p>
        </div>
        {split && (
          <ol className="hero-aks" lang="hi" aria-label={`${HERO}: ${split.akshara_count} aksharas`}>
            {split.aksharas.map((a, i) => (
              <li key={i}><b>{a}</b><small>{Array.from(a).length} code point{Array.from(a).length === 1 ? "" : "s"}</small></li>
            ))}
          </ol>
        )}
        <div className="hero-intro">
          <div>
            <p className="hi-title" lang="hi">ख़बर नहीं, न्यूज़रूम पढ़ना</p>
            <h1 tabIndex={-1}>Reading the newsroom, not the news</h1>
            <p className="lede">{data
              ? <>Phase 1 builds and measures a Hindi corpus of <strong>{compact(data.phase1.clean.tokens)}</strong> words. Phase 2 finds that how a newsroom spells Hindi identifies it (<strong>{pct(data.phase2.part1_fingerprint.ortho_gbm.test.accuracy)}</strong> of articles), and that a fake-news benchmark falls to a probe that reads no words (<strong>{pct(data.phase2.part2_shortcut_audit.probe_orthography_only.all.accuracy)}</strong>).</>
              : <>How a newsroom spells and punctuates Hindi identifies it, and a Hindi fake-news benchmark can be solved without reading the news.</>}</p>
            <div className="actions">
              <Link className="btn primary" to="/corpus">Start with the corpus <Icon name="arrow" /></Link>
              <Link className="btn" to="/lens">Jump to the Orthography lens</Link>
            </div>
          </div>
          {split && (
            <aside className="anatomy" aria-label="Why the toolkit counts aksharas">
              <p className="anatomy-n">{split.akshara_count} aksharas, {split.codepoints.length} code points</p>
              <p>A reader sees <span lang="hi">{HERO}</span> as {split.akshara_count} written syllables hanging from one line; a computer stores {split.codepoints.length} characters. The toolkit counts word lengths in aksharas and never lets a highlight split one.</p>
              <Link to="/lengths">Break any word apart <Icon name="arrow" size={14} /></Link>
            </aside>
          )}
        </div>
      </header>
      {loading && <Skeleton h="24rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the results" />}
      {data && <Story d={data} />}
    </div>
  );
}

function Story({ d }: { d: Json }) {
  const c = d.phase1.clean, raw = d.phase1.raw, seg = d.phase1.segmenter_eval;
  const p1 = d.phase2.part1_fingerprint, a = d.phase2.part2_shortcut_audit, b = d.phase2.part2b_cross_publisher, g = d.phase2.part2c_genre_probe;
  const sources = Object.keys(c.per_source ?? {}).length;
  const cov90 = (c.coverage as Json[]).find((r) => r.coverage_pct === 90);
  const fullModels = Object.keys(MODEL_NAMES);
  const fullAcc = fullModels.map((m) => a.levels.L0_raw[m].all.accuracy as number);
  const social = fullModels.filter((m) => g.flagged_fake_share[m]).map((m) => g.flagged_fake_share[m].bbc_by_category.Social as number);
  const tfidf = ["tfidf_word_lr", "tfidf_char_lr"].map((m) => b.L1_destyled[m].bhaskar.macro_f1 - b.L0_raw[m].bhaskar.macro_f1);
  const oov0 = b.bhaskar_oov_rate.L0_raw, oov1 = b.bhaskar_oov_rate.L1_destyled;
  const pts = (v: number) => (v * 100).toFixed(1);

  const p1Stations: Station[] = [
    { id: "corpus", phase: 1, title: "Corpus", hi: "कॉर्पस", figure: compact(c.tokens), unit: "words",
      text: <>{int(c.types)} word types and {int(d.phase1.sentences_total)} sentences from {sources} public sources, after cleaning {compact(raw.tokens)} raw words.</>,
      to: "/corpus", go: "The six sources and where the tokens went", covers: ["/corpus", "/cleaning"] },
    { id: "clean", phase: 1, title: "Cleaning and sentence splitting", hi: "सफ़ाई और वाक्य-विभाजन", figure: dec(seg.segmenter.f1, 4), unit: "F1",
      text: <>Measured on the treebank’s gold sentences. Splitting at every danda and full stop scores {dec(seg.naive_baseline.f1, 4)}.</>,
      to: "/sentences", go: "See the rule behind each break", covers: ["/cleaning", "/sentences"] },
    { id: "stats", phase: 1, title: "Statistics", hi: "आँकड़े", figure: int(cov90?.types_needed), unit: "word types",
      text: <>That many word types ({pct(cov90?.pct_of_vocabulary / 100, 1)} of the vocabulary) cover 90% of running text. Zipf slope {signed(c.zipf_slope, 2)}, Heaps’ β {dec(c.heaps_beta)}.</>,
      to: "/vocabulary", go: "Explore the coverage curve", covers: ["/vocabulary", "/lengths", "/analyze"] },
  ];
  const p2Stations: Station[] = [
    { id: "fingerprint", phase: 2, interchange: true, title: "Orthographic fingerprint", hi: "वर्तनी की छाप", figure: pct(p1.ortho_gbm.test.accuracy), unit: "publisher accuracy",
      text: <>Six publishers from {d.n_features} spelling and punctuation features alone (chance {pct(p1.majority_baseline.accuracy)}; reading the words {pct(p1.content_tfidf_words.test.accuracy)}). Normalising the spelling drops it to {pct(p1.ortho_gbm_after_normalisation.test.accuracy)}.</>,
      to: "/lens", go: "See it on any text", covers: ["/lens"] },
    { id: "audit", phase: 2, title: "Shortcut audit", hi: "शॉर्टकट जाँच", figure: pct(a.probe_orthography_only.all.accuracy), unit: "fake-news accuracy",
      text: <>A probe that reads no words scores this; full detectors score {pct(Math.min(...fullAcc))}–{pct(Math.max(...fullAcc))}. Real BBC Social stories are flagged fake {pct(Math.min(...social), 0)}–{pct(Math.max(...social), 0)} of the time.</>,
      to: "/audit", go: "Inspect the evidence", covers: ["/audit"] },
    { id: "transfer", phase: 2, title: "Transfer", hi: "दूसरे अख़बार पर", figure: `+${pts(Math.min(...tfidf))} to +${pts(Math.max(...tfidf))}`, unit: "macro-F1 pts",
      text: <>Normalising the spelling helps TF-IDF topic models trained on BBC and tested on Dainik Bhaskar. Unknown words fall from {pct(oov0, 2)} to {pct(oov1, 2)}.</>,
      to: "/methods", go: "How it was tested (in Methods)", covers: [] },
  ];

  return (
    <>
      <section aria-labelledby="route-h" className="route-section">
        <h2 id="route-h" className="visually-hidden">The project as a route</h2>
        <div className="route">
          <Row label="Phase 1: the corpus" stations={p1Stations} turn />
          <Row label="Phase 2: the finding" stations={p2Stations} />
        </div>
      </section>
      <Evidence d={d} />
    </>
  );
}

function Row({ label, stations, turn }: { label: string; stations: Station[]; turn?: boolean }) {
  const p2 = stations[0].phase === 2;
  return (
    <div className={`route-block ${p2 ? "p2" : "p1"}`}>
      <p className="route-label">{label}</p>
      <ol className="route-row">
        <span className={`route-line ${p2 ? "p2" : ""} ${turn ? "has-turn" : ""}`} aria-hidden="true" />
        {turn && <span className="route-turn" aria-hidden="true" />}
        {stations.map((s) => (
          <li key={s.id} className={`station ${p2 ? "p2" : ""} ${s.interchange ? "interchange" : ""}`}>
            <span className="stop" aria-hidden="true" />
            <p className="st-hi" lang="hi">{s.hi}</p>
            <h3>{s.title}</h3>
            <p className="figure-num">{s.figure}{s.unit && <small>{s.unit}</small>}</p>
            <p>{s.text}</p>
            <Link className="go" to={s.to}>{s.go} <Icon name="arrow" size={14} /></Link>
            <p className="st-on">{s.covers.length ? <>{s.covers.length > 1 ? "Stations" : "Station"}: {s.covers.map((to, i) => <span key={to}>{i > 0 && " · "}<Link to={to}>{STATION_NAME[to]}</Link></span>)}</>
              : <>Told in <Link to="/methods">Methods and data</Link></>}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Claim → number → where the number lives. Lets an examiner check every headline. */
function Evidence({ d }: { d: Json }) {
  const p1 = d.phase2.part1_fingerprint, a = d.phase2.part2_shortcut_audit, g = d.phase2.part2c_genre_probe;
  const rows: [string, string, string, string][] = [
    ["Corpus after cleaning", `${int(d.phase1.clean.tokens)} words`, "phase1_corpus.json", "/corpus"],
    ["Raw whitespace types that are real words", pct(d.phase1.noise_categories.devanagari_word.types / d.phase1.raw.types), "phase1_corpus.json", "/corpus"],
    ["Sentence splitter vs treebank gold", `F1 ${dec(d.phase1.segmenter_eval.segmenter.f1, 4)}`, "phase1_corpus.json", "/sentences"],
    ["Most frequent words that cover 90% of the text", int((d.phase1.clean.coverage as Json[]).find((r) => r.coverage_pct === 90)?.types_needed), "phase1_corpus.json", "/vocabulary"],
    ["Spelling variants merged (nukta, chandrabindu, nasal, य)", int(d.phase1.variants.types_merged), "phase1_corpus.json", "/lengths"],
    ["Publisher from orthography alone (GBM, test)", pct(p1.ortho_gbm.test.accuracy), "part1_fingerprint.json", "/lens"],
    ["Publisher from words (TF-IDF, test)", pct(p1.content_tfidf_words.test.accuracy), "part1_fingerprint.json", "/lens"],
    ["Orthography model after normalisation", pct(p1.ortho_gbm_after_normalisation.test.accuracy), "part1_fingerprint.json", "/lens"],
    ["Fake news from orthography only", pct(a.probe_orthography_only.all.accuracy), "part2_shortcut_audit.json", "/audit"],
    ["Fake news from publisher name only", pct(a.probe_publisher_prior.all.accuracy), "part2_shortcut_audit.json", "/audit"],
    ["Real BBC Social stories flagged fake (word TF-IDF)", pct(g.flagged_fake_share.tfidf_word_lr.bbc_by_category.Social), "part2c_genre_probe.json", "/audit"],
  ];
  return (
    <section className="evidence" aria-labelledby="ev-h">
      <h2 id="ev-h">Where each number comes from</h2>
      <p className="muted">Every figure on these screens is read from the project’s results files when the page loads, or computed live by the models. Each file name opens the raw JSON.</p>
      <div className="table-wrap">
        <table className="timetable">
          <thead><tr><th>Claim</th><th className="n">Value</th><th className="ev-file-col">Results file (raw JSON)</th><th><span className="visually-hidden">Screen</span></th></tr></thead>
          <tbody>
            {rows.map(([claim, v, file, to]) => (
              <tr key={claim}><th scope="row">{claim}<span className="ev-file"><a href={`/api/results/${file.replace(".json", "")}`} target="_blank" rel="noreferrer"><code>{file}</code></a></span></th><td className="n strong">{v}</td><td className="ev-file-col"><a href={`/api/results/${file.replace(".json", "")}`} target="_blank" rel="noreferrer"><code>{file}</code></a></td>
                <td><Link to={to} aria-label={`View in the app: ${claim}`}>View in app</Link></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
