/* The app as two railway lines (chapters) plus Overview and Methods. One source of truth for the top bar,
   the chapter strip, page titles and "next station" links. */

export type Station = { to: string; label: string; hi: string; title: string };
export type Chapter = { id: "p1" | "p2"; label: string; short: string; hi: string; stations: Station[] };

export const CHAPTERS: Chapter[] = [
  {
    id: "p1", label: "Phase 1: the corpus", short: "Phase 1", hi: "पहला चरण: कॉर्पस",
    stations: [
      { to: "/corpus", label: "Corpus", hi: "कॉर्पस", title: "Corpus" },
      { to: "/cleaning", label: "Cleaning", hi: "सफ़ाई", title: "Cleaning lab" },
      { to: "/sentences", label: "Sentences", hi: "वाक्य", title: "Sentence splitter" },
      { to: "/vocabulary", label: "Vocabulary", hi: "शब्द-भंडार", title: "Vocabulary" },
      { to: "/lengths", label: "Lengths and variants", hi: "लंबाई और वर्तनी", title: "Lengths and spelling variants" },
      { to: "/analyze", label: "Analyze your text", hi: "अपना पाठ", title: "Analyze Hindi text" },
    ],
  },
  {
    id: "p2", label: "Phase 2: the finding", short: "Phase 2", hi: "दूसरा चरण: निष्कर्ष",
    stations: [
      { to: "/lens", label: "Orthography lens", hi: "वर्तनी लेंस", title: "Orthography lens" },
      { to: "/audit", label: "Shortcut audit", hi: "शॉर्टकट जाँच", title: "Shortcut audit" },
    ],
  },
];

export const PLAIN = [
  { to: "/", label: "Overview", title: "Overview" },
  { to: "/methods", label: "Methods and data", title: "Methods and data" },
];

export function chapterOf(path: string): Chapter | undefined {
  return CHAPTERS.find((c) => c.stations.some((s) => s.to === path));
}

export function titleOf(path: string): string | undefined {
  return CHAPTERS.flatMap((c) => c.stations).find((s) => s.to === path)?.title ?? PLAIN.find((p) => p.to === path)?.title;
}

/** Previous and next station along the whole route (Phase 1 runs on into Phase 2). */
export function neighbours(path: string): { prev?: Station; next?: Station } {
  const all = CHAPTERS.flatMap((c) => c.stations);
  const i = all.findIndex((s) => s.to === path);
  return i < 0 ? {} : { prev: all[i - 1], next: all[i + 1] };
}
