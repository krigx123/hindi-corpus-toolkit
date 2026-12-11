import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorNote, Icon, PageHead, Skeleton } from "../components/ui";
import { getJSON, type Json } from "../lib/api";
import { int, pct } from "../lib/format";
import { useResults } from "../lib/useResults";

/* Read surface: plain words, one column at reading measure, a contents list on wide screens.
   Counts come from the Phase 1 snapshot and phase2/data/data_log.json; nothing is typed in. */

const SOURCES: { id: string; name: string; what: string; url: string; licence: string }[] = [
  { id: "literature", name: "Hindi Aesthetics Corpus", what: "novels and short stories", url: "https://github.com/gayatrivenugopal/Hindi-Aesthetics-Corpus", licence: "see repository" },
  { id: "bbc_news", name: "BBC Hindi News Dataset", what: "news articles with section labels", url: "https://github.com/AadiSrivastava05/BBC-Hindi-News-Dataset-with-web-scraping-script", licence: "MIT" },
  { id: "oneindia_boom", name: "Hindi Fake News Detection Dataset", what: "real and fake news with source URLs", url: "https://github.com/BSAkash/Hindi-Fake-News-Detection-Dataset", licence: "MIT" },
  { id: "bhaskar_news", name: "Multi-label Hindi news (Dainik Bhaskar)", what: "news articles with topic labels", url: "https://github.com/virajparmaj/Multi-Label-Classification-of-Hindi-News-Articles", licence: "see repository" },
  { id: "movie_reviews", name: "Hindi-Text-Corpus", what: "film reviews", url: "https://github.com/Aryan-Verma/Hindi-Text-Corpus", licence: "see repository" },
  { id: "hdtb_treebank", name: "UD Hindi-HDTB", what: "treebank; gold sentences for the splitter test", url: "https://github.com/UniversalDependencies/UD_Hindi-HDTB", licence: "CC BY-NC-SA 4.0" },
];
const PUB: Record<string, string> = { aajtak: "AajTak", asianet: "Asianet News", bbc: "BBC Hindi", bhaskar: "Dainik Bhaskar", boom: "BOOM", oneindia: "OneIndia",
  amarujala: "Amar Ujala", vishvasnews: "Vishvas News", zeenews: "Zee News", livehindustan: "Live Hindustan" };
const TOPIC_EN: Record<string, string> = { "मनोरंजन": "Entertainment", "विज्ञान": "Science", "विदेश": "World" };

const SECTIONS = [
  ["sources", "Sources and licences"], ["p1-collect", "Phase 1: collection and formats"], ["p1-clean", "Phase 1: cleaning and words"],
  ["p1-seg", "Phase 1: sentences"], ["p1-limits", "Phase 1: limitations"],
  ["datasets", "Phase 2 datasets and splits"], ["tests", "How each claim was tested"],
  ["variance", "Run-to-run variance"], ["app-models", "Models in this app"], ["limits", "Limitations"], ["reproduce", "Reproduce it"],
] as const;

export default function Methods() {
  const { data, error, loading } = useResults();
  return (
    <div className="page">
      <PageHead hi="तरीक़ा और डेटा" title="Methods and data"
        lede="Where the text came from, how it was split, how each number was tested, and what the study cannot tell you." />
      {loading && <Skeleton h="20rem" />}
      {error != null && <ErrorNote error={error} title="Could not load the results" />}
      {data && (
        <div className="read-layout">
          <nav className="toc" aria-label="On this page">
            <p className="toc-h">On this page</p>
            <ol>{SECTIONS.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ol>
          </nav>
          <article className="prose">
            <Sources d={data} />
            <Phase1Method d={data} />
            <Datasets d={data} />
            <Tests d={data} />
            <Variance />
            <AppModels d={data} />
            <Limits d={data} />
            <Reproduce repo={data.repo_url} />
          </article>
        </div>
      )}
    </div>
  );
}

function Sources({ d }: { d: Json }) {
  const clean = d.phase1.clean.per_source, raw = d.phase1.raw.per_source, sents = d.phase1.sentences_per_source ?? {};
  return (
    <section aria-labelledby="sources">
      <h2 id="sources">Sources and licences</h2>
      <p>Six public sources make the Phase 1 corpus. The corpus is not stored in the repository: the sources carry their own licences,
        so <code>hindi-corpus build</code> downloads them and rebuilds everything. Word counts are after cleaning (Devanagari words only).</p>
      <div className="table-wrap wide">
        <table className="timetable">
          <thead><tr><th>Source</th><th className="n">Raw tokens</th><th className="n">Clean words</th><th className="n">Sentences</th><th>Licence</th></tr></thead>
          <tbody>
            {SOURCES.map((s) => (
              <tr key={s.id}>
                <th scope="row"><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a><span className="cell-sub">{s.what}</span></th>
                <td className="n">{int(raw[s.id]?.tokens)}</td><td className="n">{int(clean[s.id]?.tokens)}</td><td className="n">{int(sents[s.id])}</td>
                <td>{s.licence}</td>
              </tr>
            ))}
            <tr className="total"><th scope="row">All sources</th><td className="n">{int(d.phase1.raw.tokens)}</td><td className="n">{int(d.phase1.clean.tokens)}</td>
              <td className="n">{int(d.phase1.sentences_total)}</td><td /></tr>
          </tbody>
        </table>
      </div>
      <p>The toolkit’s code is MIT-licensed. The FastText embeddings used by the neural detectors were trained only on the literature,
        film-review and treebank text ({int(d.phase2.embedding_clean_log.tokens)} words), so they never saw the news being classified.</p>
    </section>
  );
}

function Datasets({ d }: { d: Json }) {
  const log = d.phase2.data_log;
  const pubs = Object.entries(log.publishers as Record<string, Record<string, number>>);
  const fake = Object.entries(log.fakenews as Record<string, Record<string, number>>).sort((a, b) => (b[1].fake + b[1].real) - (a[1].fake + a[1].real));
  const fsum = fake.reduce((acc, [, v]) => [acc[0] + v.fake, acc[1] + v.real], [0, 0]);
  const topics = log.topics as Record<string, Record<string, number>>;
  const topicNames = Object.keys(topics.bbc);
  return (
    <section aria-labelledby="datasets">
      <h2 id="datasets">Phase 2 datasets and splits</h2>
      <p>Phase 2 keeps the text exactly as each publisher wrote it, because Phase 1 cleaning would erase the very conventions under study.
        Of {int(log.documents_in)} documents, {int(log.ambiguous_texts_dropped)} with an ambiguous publisher were dropped and
        duplicates were removed on normalised text, leaving {int(log.after_dedup)}. Publisher names and links are masked in every model input.</p>

      <h3>Publishers (Part 1)</h3>
      <p>The same number of articles per publisher, so chance is one in {pubs.length}; split 70 / 15 / 15 with a fixed seed.</p>
      <div className="table-wrap">
        <table className="timetable">
          <thead><tr><th>Publisher</th><th className="n">Train</th><th className="n">Validation</th><th className="n">Test</th></tr></thead>
          <tbody>{pubs.map(([p, v]) => <tr key={p}><th scope="row">{PUB[p] ?? p}</th><td className="n">{int(v.train)}</td><td className="n">{int(v.val)}</td><td className="n">{int(v.test)}</td></tr>)}</tbody>
        </table>
      </div>

      <h3>Fake-news benchmark (Part 2)</h3>
      <p>Labels come from the benchmark; the publisher was recovered from each article’s URL. Most publishers have only one label, which
        is what lets a model that only knows the publisher score {pct(d.phase2.part2_shortcut_audit.probe_publisher_prior.all.accuracy)}.
        Split {int(log.fakenews_split.train)} / {int(log.fakenews_split.val)} / {int(log.fakenews_split.test)}.</p>
      <div className="table-wrap">
        <table className="timetable">
          <thead><tr><th>Publisher</th><th className="n">“Fake”</th><th className="n">“Real”</th><th className="n">Share fake</th></tr></thead>
          <tbody>
            {fake.map(([p, v]) => {
              const one = v.fake === 0 || v.real === 0;
              return <tr key={p} className={one ? "" : "is-finding"}><th scope="row">{PUB[p] ?? p}{!one && <span className="cell-sub">has both labels</span>}</th>
                <td className="n">{int(v.fake)}</td><td className="n">{int(v.real)}</td><td className="n">{pct(v.fake / (v.fake + v.real), 0)}</td></tr>;
            })}
            <tr className="total"><th scope="row">All</th><td className="n">{int(fsum[0])}</td><td className="n">{int(fsum[1])}</td><td className="n">{pct(fsum[0] / (fsum[0] + fsum[1]), 0)}</td></tr>
          </tbody>
        </table>
      </div>

      <h3>Topics (Part 2b)</h3>
      <p>BBC Hindi and Dainik Bhaskar articles on three topics both publishers cover. Topic models are trained on BBC and tested on Bhaskar.</p>
      <div className="table-wrap">
        <table className="timetable">
          <thead><tr><th>Topic</th><th className="n">BBC Hindi</th><th className="n">Dainik Bhaskar</th></tr></thead>
          <tbody>{topicNames.map((t) => <tr key={t}><th scope="row"><span lang="hi" style={{ display: "block" }}>{t}</span><span className="cell-sub">{TOPIC_EN[t] ?? ""}</span></th>
            <td className="n">{int(topics.bbc[t])}</td><td className="n">{int(topics.bhaskar[t])}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Tests({ d }: { d: Json }) {
  const p1 = d.phase2.part1_fingerprint, g = d.phase2.part2c_genre_probe, b = d.phase2.part2b_cross_publisher;
  const seg = d.phase1.segmenter_eval.segmenter;
  return (
    <section aria-labelledby="tests">
      <h2 id="tests">How each claim was tested</h2>
      <dl className="claims">
        <dt>The sentence splitter is accurate</dt>
        <dd>Compared with the {int(seg.gold)} gold sentence boundaries of the Hindi Dependency Treebank: precision {pct(seg.precision)}, recall {pct(seg.recall)}.
          The baseline splits after every danda, full stop, question and exclamation mark. <Link to="/analyze">Try the splitter</Link>.</dd>
        <dt>Orthography identifies the publisher</dt>
        <dd>{d.n_features} rates per 1,000 Devanagari letters, or shares between two spellings (nukta use, danda versus full stop, chandrabindu versus anusvara, encoding of nukta letters,
          invisible characters, quotes and dashes), with no words. A gradient-boosting model is trained on the training split, checked on the validation split and scored on
          the {int(p1.n.test)} test articles. Normalising the spelling and re-scoring shows how much of the signal is orthography. <Link to="/lens">See the features</Link>.</dd>
        <dt>The fake-news benchmark has shortcuts</dt>
        <dd>Probes that never read content (always “real”, length, publisher, orthography) are compared with four full detectors at three text
          levels: as published, de-styled (spelling normalised, publisher names and links removed) and de-genred (fact-check vocabulary also removed).
          Leave-one-publisher-out tests each publisher the detector never trained on. <Link to="/audit">Open the audit</Link>.</dd>
        <dt>“Fake” means “fact-check”</dt>
        <dd>The detectors were applied to {int(g.bbc_articles)} BBC Hindi and {int(g.bhaskar_articles)} Dainik Bhaskar articles, all real news,
          and the share flagged fake was counted per BBC section.</dd>
        <dt>Normalisation helps transfer</dt>
        <dd>Topic models trained on {int(b.sizes.bbc_train)} BBC articles were tested on {int(b.sizes.bhaskar_test)} Bhaskar articles, with and without
          normalisation; the share of Bhaskar words never seen in training fell from {pct(b.bhaskar_oov_rate.L0_raw, 2)} to {pct(b.bhaskar_oov_rate.L1_destyled, 2)}.</dd>
      </dl>
    </section>
  );
}

function Variance() {
  return (
    <section aria-labelledby="variance">
      <h2 id="variance">Run-to-run variance</h2>
      <p>All splits use a fixed seed. A second full run on a Windows laptop reproduced every TF-IDF and gradient-boosting number exactly.
        Scores of the FastText-based models (averaged FastText and the CNN) moved by up to about four points, because multi-threaded FastText
        training is not bit-for-bit repeatable. Read small differences between those models, such as the FastText transfer gains, as noise.</p>
    </section>
  );
}

function AppModels({ d }: { d: Json }) {
  const card = d.models?.card;
  return (
    <section aria-labelledby="app-models">
      <h2 id="app-models">Models in this app</h2>
      <p>The paper’s scripts do not save models, so <code>phase2/scripts/16_export_models.py</code> retrains the two models this app uses, on the
        same training splits and with the same settings, and checks them against the paper.</p>
      {card ? (
        <div className="table-wrap">
          <table className="timetable">
            <thead><tr><th>Model</th><th>Used by</th><th className="n">Test accuracy</th><th className="n">Paper</th></tr></thead>
            <tbody>
              <tr><th scope="row">Gradient boosting on {d.n_features} orthographic features</th><td><Link to="/lens">Orthography lens</Link></td>
                <td className="n">{pct(card.publisher_gbm.accuracy)}</td><td className="n">{pct(card.reference_part1_ortho_gbm_test.accuracy)}</td></tr>
              <tr><th scope="row">Word TF-IDF + logistic regression, fake-news</th><td><Link to="/audit">Try the detector</Link></td>
                <td className="n">{pct(card.fakenews_tfidf.accuracy)}</td><td className="n">{pct(d.phase2.part2_shortcut_audit.levels.L0_raw.tfidf_word_lr.all.accuracy)}</td></tr>
            </tbody>
          </table>
        </div>
      ) : <p className="notice">The models have not been created on this machine. Run <code>python web/dev.py --setup-models</code>.</p>}
      <p className="small muted">The exported detector reads text with publisher names and links masked, as in the genre probe; the paper’s figure is for raw text.</p>
    </section>
  );
}

function Limits({ d }: { d: Json }) {
  const log = d.phase2.data_log;
  return (
    <section aria-labelledby="limits">
      <h2 id="limits">Limitations</h2>
      <ul>
        <li>Six publishers, {int(log.publishers.bbc.train + log.publishers.bbc.val + log.publishers.bbc.test)} articles each. A fingerprint learned here may not hold for other outlets, or for the same outlet after a change of house style or CMS.</li>
        <li>The articles were scraped at different times by different people; some conventions (for example, invisible characters) may come from the scrapers rather than the newsroom.</li>
        <li>The audit studies one fake-news benchmark. It shows that this benchmark rewards shortcuts, not that every Hindi fake-news dataset does.</li>
        <li>Short texts are unreliable: the fingerprint needs roughly a hundred words before the prediction settles (the lens shows this live).</li>
        <li>Rule-based cleaning and splitting: abbreviations outside the built-in list can still cause a wrong sentence break.</li>
        <li>The live detector sees only what you paste; in the study it read whole articles, so a headline alone can score differently.</li>
      </ul>
    </section>
  );
}

function Reproduce({ repo }: { repo: string }) {
  return (
    <section aria-labelledby="reproduce">
      <h2 id="reproduce">Reproduce it</h2>
      <p>Python 3.9 to 3.13 (gensim has no 3.14 build yet). From the repository root:</p>
      <pre className="cmd"><code>{`pip install -e ".[build]" gensim scikit-learn torch matplotlib
python phase2/scripts/run_all.py
python phase2/scripts/16_export_models.py`}</code></pre>
      <p>The first command rebuilds the Phase 1 corpus and downloads the six sources. Every reported number is written to <code>phase2/results/*.json</code>,
        which is what this app reads.</p>
      <p><a className="btn" href={repo} target="_blank" rel="noreferrer">Source code on GitHub <Icon name="external" size={16} /></a></p>
    </section>
  );
}

type Rules = { cleaning: { key: string; label: string; why: string }[]; segmentation: Record<string, string>; abbreviations: string[];
  initials: string[]; variant_stops: string; build: { boilerplate_min_repeat: number; near_duplicate_overlap: number; long_paragraph_words: number; glued_aksharas: number } };

/** Phase 1 method, with every rule read from hindi_corpus through /api/phase1/rules. */
function Phase1Method({ d }: { d: Json }) {
  const [r, setR] = useState<Rules | null>(null);
  useEffect(() => { getJSON<Rules>("/api/phase1/rules").then(setR).catch(() => {}); }, []);
  const p = d.phase1, seg = p.segmentation ?? {}, acct = p.token_accounting ?? {};
  const sum = (k: string) => Object.values(acct as Record<string, Record<string, number>>).reduce((a, x) => a + (x[k] ?? 0), 0);
  const L = p.cleaning_per_source as Record<string, Json>;
  const glued = Object.values(L).reduce((a: number, x: Json) => a + x.paras_dropped_spaces_missing, 0);
  return (
    <>
      <section aria-labelledby="p1-collect">
        <h2 id="p1-collect">Phase 1: collection and formats</h2>
        <p><code>hindi-corpus build</code> clones only the needed files of each source repository (a sparse, shallow git clone), then converts each format to plain text:
          CSV and Excel cells become paragraphs, CoNLL-U contributes its <code>{"# text ="}</code> lines, and the literature folder is read file by file. Output is one paragraph per line, a blank line between documents.</p>
        <p>Every source file was checked the way <code>file</code>, <code>iconv</code> and <code>dos2unix</code> would: valid UTF-8, no byte-order mark, and line ends. The extracted text is UTF-8 without BOM and with LF line ends throughout; Windows line ends found in some spreadsheets, CSV files and one literature file were converted. The per-file results are on the <Link to="/corpus">Corpus</Link> station.</p>
      </section>
      <section aria-labelledby="p1-clean">
        <h2 id="p1-clean">Phase 1: cleaning and words</h2>
        <p>Each paragraph goes through these rules, in this order (<code>hindi_corpus.normalize.CLEAN_STEPS</code>). Punctuation is kept, because the sentence splitter needs it.</p>
        {r ? <ol className="method-list">{r.cleaning.map((c) => <li key={c.key}><strong>{c.label}</strong>: {c.why}.</li>)}</ol> : <p className="muted small">Loading the rules…</p>}
        <p>A paragraph is then dropped if it is not mostly Devanagari (more Latin than Devanagari letters, or more than 10% of another Indic or Perso-Arabic script), or if a single “word” is {r?.build.glued_aksharas ?? "16"} aksharas or longer, a sign that the spaces were lost in scraping ({int(glued)} paragraphs).
          Documents seen before are removed exactly, and as near duplicates when {r ? pct(r.build.near_duplicate_overlap, 0) : "half"} or more of their paragraphs of {r?.build.long_paragraph_words ?? 8}+ words were already seen. Short paragraphs repeated {r?.build.boilerplate_min_repeat ?? 5} or more times are boilerplate.
          Together these removed {int(sum("duplicate_documents") + sum("near_duplicate_documents"))} raw tokens of duplicated documents.</p>
        <p><strong>Words.</strong> A word is a maximal run of Devanagari letters and signs; a hyphenated compound (अलग-अलग) stays one word. Numbers in either script, English words and punctuation are not words. A fragment that starts with a vowel sign, virama or nukta is encoding debris and is dropped.</p>
        <p><strong>Aksharas.</strong> Word length is counted in aksharas, the written syllables: a letter that is not followed by a virama ends an akshara, so a conjunct (क्ष, स्त्री) counts once and its vowel signs belong to it. A word-final consonant with a virama (जगत्) joins the akshara before it.</p>
        <p><strong>Spelling variants.</strong> Words are grouped when they differ only in a nukta, chandrabindu against anusvara, a nasal consonant before a stop ({r ? <span lang="hi">{r.variant_stops.slice(0, 5)}… </span> : null}) against anusvara, or the य of गयी and गये after a letter. उन्होंने and जन्म are not variants (the nasal is not before a stop), and the word ये is never merged with ए. This gives {int(p.variants?.types_merged)} merged spellings.</p>
      </section>
      <section aria-labelledby="p1-seg">
        <h2 id="p1-seg">Phase 1: sentences</h2>
        <p>A sentence ends after । ॥ ? or !, with closing quotes and brackets kept on the sentence. A full stop also ends a sentence, except in these cases:</p>
        {r ? <ul className="method-list">{Object.entries(r.segmentation).filter(([, v]) => v.includes("not an end")).map(([k, v]) => <li key={k}>{v}</li>)}</ul> : null}
        {r && <p className="small">Abbreviations recognised: <span lang="hi">{r.abbreviations.join(", ")}</span>. Initials: <span lang="hi">{r.initials.join(", ")}</span>.</p>}
        <p>The end of a paragraph always ends a sentence. Literature and the treebank already have one sentence per line and are not split again. Repeated sentences of four or more words were removed ({int(seg.sentences_duplicate_removed)}).
          The splitter was scored against the treebank’s gold sentences (F1 {p.segmenter_eval.segmenter.f1.toFixed(4)}; naive split {p.segmenter_eval.naive_baseline.f1.toFixed(4)}); see the <Link to="/sentences">Sentences</Link> station.</p>
      </section>
      <section aria-labelledby="p1-limits">
        <h2 id="p1-limits">Phase 1: limitations</h2>
        <ul>
          <li><strong>Glued words.</strong> Some scraped text lost its spaces (“हैविश्वास”). Very long runs are caught and dropped; shorter glued pairs stay in and add false word types.</li>
          <li><strong>Punctuation stripped upstream.</strong> The literature source has no sentence punctuation, so its lines are taken as given; {int(seg.unpunctuated_paragraphs)} long paragraphs elsewhere with no punctuation at all cannot be split by rule and are set aside.</li>
          <li><strong>Rule-based splitting.</strong> An abbreviation missing from the list can still cause a wrong break, and a sentence that ends with an initial-like word can be missed.</li>
          <li><strong>Variants are an upper bound.</strong> Two different words that differ only in a nukta (rare, but possible) are counted as one word spelled two ways.</li>
          <li><strong>Genre balance.</strong> Literature is {pct((p.sources as Json[]).find((x) => x.id === "literature")?.clean_tokens / p.clean.tokens, 0)} of the clean words, so corpus-wide figures lean towards literary Hindi.</li>
        </ul>
      </section>
    </>
  );
}
