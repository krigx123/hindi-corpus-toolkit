---
name: Hindi Corpus Toolkit
description: A bilingual research instrument set as Shirorekha, the headline bar every Devanagari letter hangs from. Ink on paper, headings hanging from heavy bars, one marigold accent.
colors:
  ground: "#fcfcfb"
  surface: "#fcfcfb"
  surface-2: "#f0f0ed"
  ink: "#16181d"
  ink-2: "#41454e"
  ink-3: "#5f646e"
  rule: "#e2e3e5"
  rule-strong: "#b9bcc2"
  marigold: "#f2a900"
  marigold-edge: "#c98a00"
  marigold-tint: "#fdf0c9"
  finding: "#bf7f00"
  finding-text: "#8a5b00"
  context-grey: "#878d97"
  context-grey-strong: "#7b818b"
  ok: "#1d7a4b"
  warn: "#8a5a00"
  danger: "#b42330"
  danger-tint: "#fbe3e5"
  focus: "#16181d"
  selection: "#fbe2a0"
  conv-nukta: "#0b6f6a"
  conv-nukta-bg: "#d4efed"
  conv-nasal: "#a64b07"
  conv-nasal-bg: "#fbe5d3"
  conv-ya: "#4f6d0e"
  conv-ya-bg: "#e6efcf"
  conv-danda: "#3b4a6b"
  conv-danda-bg: "#e0e6f1"
  conv-stop: "#b3202b"
  conv-stop-bg: "#fbdfe1"
  conv-invisible: "#9a1277"
  conv-invisible-bg: "#f7dcef"
  ground-dark: "#121316"
  surface-2-dark: "#1d1f23"
  ink-dark: "#efede7"
  ink-2-dark: "#c4c2bb"
  ink-3-dark: "#9d9b95"
  rule-dark: "#2c2e33"
  rule-strong-dark: "#4a4d54"
  marigold-dark: "#f2a900"
  finding-dark: "#f2a900"
  finding-text-dark: "#f5b83a"
  finding-tint-dark: "#33270a"
  context-grey-dark: "#6f747d"
  focus-dark: "#f2a900"
typography:
  display:
    fontFamily: "Rozha One, Yantramanav, Noto Serif Devanagari, serif"
    fontSize: "clamp(2.5rem, 5.4vw, 4.25rem)"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  hero-word:
    fontFamily: "Rozha One"
    fontSize: "clamp(5rem, 14vw, 13rem)"
    fontWeight: 400
    lineHeight: 1.12
  section:
    fontFamily: "Rozha One, Yantramanav, serif"
    fontSize: "clamp(1.75rem, 3vw, 2.25rem)"
    fontWeight: 400
    lineHeight: 1.4
  figure-number:
    fontFamily: "Rozha One, Yantramanav, serif"
    fontSize: "clamp(2.25rem, 3.6vw, 3rem)"
    fontWeight: 400
    lineHeight: 1.25
  plate-hindi:
    fontFamily: "Rozha One"
    fontSize: "clamp(2.25rem, 4vw, 3.25rem)"
    fontWeight: 400
    lineHeight: 1.35
  title:
    fontFamily: "Yantramanav, Noto Sans Devanagari, Nirmala UI, Mangal, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 700
    lineHeight: 1.3
  reading:
    fontFamily: "Yantramanav, Noto Sans Devanagari, Nirmala UI, Mangal, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 2.05
  body:
    fontFamily: "Yantramanav, Noto Sans Devanagari, Nirmala UI, Mangal, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Yantramanav"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.4
  caption:
    fontFamily: "Yantramanav"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
rounded:
  none: "0"
spacing:
  s1: "0.25rem"
  s2: "0.5rem"
  s3: "0.75rem"
  s4: "1rem"
  s5: "1.5rem"
  s6: "2rem"
  s7: "3rem"
  s8: "4.5rem"
  measure: "64ch"
  page: "1240px"
  bar: "10px"
  bar-2: "6px"
  bar-3: "2px"
components:
  topbar:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
  brand:
    typography: "{typography.section}"
    borderTop: "6px solid {colors.ink}"
  nav-item-current:
    borderTop: "4px solid {colors.marigold}"
    fontWeight: 700
  chapter-stop-current:
    borderTop: "10px solid {colors.marigold}"
  page-head:
    borderTop: "{spacing.bar} solid {colors.ink}"
    typography: "{typography.display}"
  answer-plate:
    borderTop: "{spacing.bar} solid {colors.marigold}"
    typography: "{typography.plate-hindi}"
  button:
    border: "2px solid {colors.ink}"
    rounded: "{rounded.none}"
    height: "42px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  panel:
    borderTop: "{spacing.bar-3} solid {colors.ink}"
    backgroundColor: "transparent"
  timetable-head:
    borderBottom: "{spacing.bar-3} solid {colors.ink}"
    textColor: "{colors.ink-3}"
---

# Design System: Hindi Corpus Toolkit

## Overview

**North Star: "Shirorekha".** Every Devanagari letter hangs from a headline bar, the shirorekha. The app takes that one idea as its whole visual world: page titles hang from a 10px ink bar, sections from 6px, figures and panels from 2px. Boxes, cards, shadows and rounded corners give way to rules. The Overview opens with न्यूज़रूम at poster size, hanging from the bar, and split into its four aksharas by the toolkit's own `split_aksharas`, so the first thing a viewer sees is the project's idea: a reader counts aksharas, a computer counts code points.

This replaced the Indian Railways station-board world (navy, board yellow, finding blue) on branch `web-phase1`, after the user chose it from five mock directions (`web/design-options/`). The structure of the app (two chapters of stations, Overview, Methods) is unchanged; only the look moved.

Mode: Operate and Read. A precise, quiet instrument with one loud moment (the hero word) and an Indian editorial voice.

## Colors

- **Ink and paper.** `#16181d` on `#fcfcfb`. Dark mode inverts to `#efede7` on `#121316`; the bars invert with it.
- **Marigold `#f2a900`** means "you are here" or "this is the answer": the current top-nav item's bar, the current stop on the chapter strip, the prediction plate's bar, the coverage cursor, the hairline between hero aksharas.
- **Finding** is the same marigold, darkened to `#bf7f00` for chart marks (3.3:1 on paper) and `#8a5b00` for text (5.7:1). In dark mode both are the bright marigold.
- **Context grey** `#878d97` (3.2:1) for every non-finding series.
- **Convention colours are fixed** and unchanged from the earlier world (nukta teal, nasal amber, य olive, danda slate, Latin full stop red, invisible magenta), so a mark means the same thing in text, chip, legend and table.

### Named Rules
- **The Marigold Rule.** Marigold is for "you are here", the answer, and the finding series. Never for buttons, badges or decoration.
- **The One Accent Rule.** A chart has one finding series in marigold; everything else is grey, separated by dash style if needed. Values are labelled; bars start at zero.
- **The Fixed Legend Rule.** A convention's colour never changes between views and no other element borrows it.

## Typography

- **Rozha One** (display, one weight): page titles in Hindi, section headings, figure numbers, the prediction plate, the hero word. Never below about 1.4rem: its thin strokes break up at text sizes.
- **Yantramanav** 400/500/700 for everything else: body, labels, tables, charts, running Devanagari.
- The bilingual page head: the Hindi title is the display line hanging from the bar; the English `h1` sits under it in Yantramanav bold.
- Running Devanagari gets line-height 1.75 to 2.1. No letter-spacing, uppercase or truncation of Devanagari, ever.
- Both families are bundled through @fontsource, so the app works offline. Each Devanagari file is re-registered for U+200C–200D in `main.tsx`, so a joiner inside a conjunct (पोस्‍ट) is shaped with its cluster.

## Layout

- Page max 1240px; reading measure 64ch.
- Hierarchy by bar weight: page 10px → section 6px → figure/panel/table 2px → row hairline 1px.
- Station grids (Overview, chapter strip, sources) hang each item from its own bar instead of boxing it.
- Responsive to 390px: grids collapse to one column, the chapter strip scrolls sideways with edge fades, the top nav becomes a menu with the chapter stations listed.

## Elevation & Depth

None. No shadows, gradients or blur. Depth is bar weight and the `surface-2` tint (used for code, dropped lines in the cleaning lab, and the "in depth" notes).

## Shapes

Square everywhere: radius 0 on buttons, inputs, chips, marks and tables.

## Components

- **Top bar:** paper; brand in Rozha hanging from a 6px bar; nav items carry a 4px top bar, marigold when current.
- **Chapter strip:** the chapter's stations hang from one continuous 4px ink bar; the current station's segment is a 10px marigold bar. The Phase 2 terminus (Methods) is dashed.
- **Answer plate:** a 10px marigold bar, the publisher's Hindi name in Rozha, the English name, then a 2px ink rule over confidence, paper accuracy and the actual publisher. Tentative: dashed grey bar. Empty: grey bar.
- **Buttons:** 2px ink border, square; primary is solid ink with paper text.
- **Segmented control and tabs:** ink outline; the selected segment is solid ink; the selected tab carries a 6px ink bar on top.
- **Tables:** no box; ink-3 header labels over a 2px ink rule, hairline rows, a 4px ink rule above totals.
- **Akshara breakdown:** each akshara in Rozha hanging from a 4px ink bar, separated by a marigold hairline; code points below in small tiles.
- **Charts:** marigold finding, grey context, values labelled, a table behind every chart.

## Do's and Don'ts

Do:
- Hang every heading from a bar of the right weight.
- Put the answer under the marigold bar and nothing else under it.
- Keep every highlight on whole grapheme clusters.

Don't:
- Don't use Rozha One for body text, labels or anything under ~1.4rem.
- Don't add boxes, cards, shadows, gradients or rounded corners.
- Don't use marigold outside "you are here", the answer plate and the finding series.
- Don't let a heading's bar overlap Devanagari that has marks above the headline (ि, े, ँ); only the hero word, chosen because it has none, touches its bar.
- Don't letter-space, uppercase or ellipsis-truncate Devanagari.
- Don't make normalised characters vanish; strike them through.
