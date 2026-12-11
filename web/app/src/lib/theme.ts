/* Light / dark / auto. "auto" follows the OS; the resolved theme is set as <html data-theme>, which the CSS reads.
   For a projector in a lit room, choose Light: the OS of the presenting laptop may be in dark mode. */
import { useEffect, useState } from "react";

export type ThemeChoice = "auto" | "light" | "dark";
const KEY = "hct-theme";
const mq = () => window.matchMedia("(prefers-color-scheme: dark)");

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "auto" && mq().matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    try { const c = localStorage.getItem(KEY); if (c === "light" || c === "dark") return c; } catch { /* private mode */ }
    return "auto";
  });
  useEffect(() => {
    apply(choice);
    try { if (choice === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* ignore */ }
    if (choice !== "auto") return;
    const m = mq(); const on = () => apply("auto");
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [choice]);
  return [choice, setChoice] as const;
}
