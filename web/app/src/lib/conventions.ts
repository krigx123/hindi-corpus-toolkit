/* The orthographic conventions the lens highlights. One fixed colour each (see styles.css --c-*),
   the same in the text, the legend and the feature table. Patterns live in web/api/orthography.py,
   mirroring phase2/scripts/ortho.py. */
export type Convention = { kind: string; label: string; example: string; rule: string; group: string; normalisesTo?: string };

export const CONVENTIONS: Convention[] = [
  { kind: "nukta", label: "Nukta", example: "फ़", group: "nukta",
    rule: "A dot under the letter marks a loan sound (फ़ = f, ज़ = z). Some newsrooms always write it, some never do.", normalisesTo: "फ (optional nukta removed; ड़ ढ़ kept)" },
  { kind: "precomposed", label: "Precomposed nukta", example: "\u095e", group: "nukta",
    rule: "The same letter stored as one code point (फ़ = U+095E) instead of letter + nukta. It looks identical; only the encoding differs.", normalisesTo: "letter + nukta, then as above" },
  { kind: "chandrabindu", label: "Chandrabindu", example: "ँ", group: "nasal",
    rule: "The moon-and-dot nasal sign (यहाँ). Many publishers write the plain dot, anusvara, instead (यहां).", normalisesTo: "anusvara ं" },
  { kind: "nasal_cluster", label: "Nasal cluster", example: "न्द", group: "nasal",
    rule: "A half nasal consonant before a stop (हिन्दी). The same word is often written with anusvara (हिंदी).", normalisesTo: "anusvara ं" },
  { kind: "ya_shruti", label: "य-spelling", example: "गये", group: "ya",
    rule: "Older य spellings of verb endings (गये, गयी) against the modern standard (गए, गई).", normalisesTo: "ए / ई" },
  { kind: "danda", label: "Danda", example: "।", group: "danda",
    rule: "The Devanagari full stop. Counting dandas against Latin full stops is the strongest single fingerprint.", normalisesTo: "kept" },
  { kind: "fullstop", label: "Latin full stop", example: ".", group: "stop",
    rule: "A Latin full stop ending a Hindi sentence. Some newsrooms use it everywhere instead of the danda.", normalisesTo: "danda ।" },
  { kind: "pipe", label: "Pipe as danda", example: "|", group: "stop",
    rule: "The vertical bar | typed in place of a danda because it is on the keyboard.", normalisesTo: "danda ।" },
  { kind: "invisible", label: "Zero-width character", example: "ZWJ", group: "invisible",
    rule: "Invisible characters (zero-width joiner, non-joiner, space, BOM, soft hyphen) left by keyboards and content systems.", normalisesTo: "removed" },
  { kind: "nbsp", label: "No-break space", example: "NBSP", group: "invisible",
    rule: "A no-break space that looks like an ordinary space.", normalisesTo: "ordinary space" },
];

export const BY_KIND: Record<string, Convention> = Object.fromEntries(CONVENTIONS.map((c) => [c.kind, c]));

export const GROUP_LABEL: Record<string, string> = {
  nukta: "Nukta", nasal: "Nasals", ya_shruti: "य-spellings", punctuation: "Punctuation",
  quotes_dashes: "Quotes and dashes", encoding: "Encoding",
};
