import "@fontsource/yantramanav/400.css";
import "@fontsource/yantramanav/500.css";
import "@fontsource/yantramanav/700.css";
import "@fontsource/rozha-one/400.css";
import "./styles.css";
import y400 from "@fontsource/yantramanav/files/yantramanav-devanagari-400-normal.woff2?url";
import y500 from "@fontsource/yantramanav/files/yantramanav-devanagari-500-normal.woff2?url";
import y700 from "@fontsource/yantramanav/files/yantramanav-devanagari-700-normal.woff2?url";
import r400 from "@fontsource/rozha-one/files/rozha-one-devanagari-400-normal.woff2?url";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";

// ZWJ/ZWNJ appear in both the Devanagari and the Latin subset files, and the Latin file is declared last.
// Re-register each Devanagari file for U+200C-200D, so a joiner inside a conjunct (पोस्‍ट) is shaped by
// the same font as the rest of its cluster.
if ("fonts" in document) {
  const faces: [string, string, string][] = [
    ["Yantramanav", y400, "400"], ["Yantramanav", y500, "500"], ["Yantramanav", y700, "700"], ["Rozha One", r400, "400"],
  ];
  for (const [family, url, weight] of faces) {
    document.fonts.add(new FontFace(family, `url(${url}) format("woff2")`, { unicodeRange: "U+200C-200D", weight, display: "swap" }));
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
