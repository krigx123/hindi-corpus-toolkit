import "@fontsource-variable/anek-devanagari/standard.css";
import "./styles.css";
import zwjFont from "@fontsource-variable/anek-devanagari/files/anek-devanagari-devanagari-standard-normal.woff2?url";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";

// ZWJ/ZWNJ appear in both the Devanagari and the Latin subset files. Re-register the Devanagari file
// for U+200C-200D last, so joiners inside a conjunct (पोस्‍ट) are shaped by the same font as their cluster.
if ("fonts" in document) {
  const f = new FontFace("Anek Devanagari Variable", `url(${zwjFont}) format("woff2")`, {
    unicodeRange: "U+200C-200D", weight: "100 800", stretch: "75% 125%", display: "swap",
  });
  document.fonts.add(f);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
