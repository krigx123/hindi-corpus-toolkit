/* A word shown twice: as the aksharas a reader sees (from hindi_corpus.tokenize.split_aksharas, via the
   API) and as the Unicode code points a computer stores. Display only: the splitting happens on the server. */
import type { CodePoint } from "../lib/api";

/** One code point drawn on its own: a vowel sign, nukta or virama sits on a dotted circle (the
    typographic convention for a combining mark); an invisible character is shown as a named tag. */
export function CpGlyph({ c }: { c: { char: string; code: string } }) {
  const cp = c.char.codePointAt(0) ?? 0;
  const invisible: Record<string, string> = { "U+200B": "ZWSP", "U+200C": "ZWNJ", "U+200D": "ZWJ", "U+00A0": "NBSP", "U+FEFF": "BOM", "U+00AD": "SHY", "U+0020": "space" };
  if (invisible[c.code]) return <span className="tag-hidden">{invisible[c.code]}</span>;
  const combining = (cp >= 0x900 && cp <= 0x903) || (cp >= 0x93a && cp <= 0x94f && cp !== 0x93d) || (cp >= 0x951 && cp <= 0x957) || cp === 0x962 || cp === 0x963;
  return <>{combining ? "\u25cc" + c.char : c.char}</>;
}


export function AksharaBreakdown({ aksharas, codepoints }: { aksharas: string[]; codepoints: CodePoint[] }) {
  return (
    <>
      <div className="akshara-row" lang="hi" aria-label={`${aksharas.length} aksharas`}>{aksharas.map((a, i) => <span className="akshara" key={i}>{a}</span>)}</div>
      <div className="codepoint-row" aria-label={`${codepoints.length} code points`}>
        {codepoints.map((c, i) => (
          <span className="cp" key={i} title={c.name}><span className="cp-char" lang="hi"><CpGlyph c={c} /></span><span className="cp-code">{c.code}</span></span>
        ))}
      </div>
    </>
  );
}
