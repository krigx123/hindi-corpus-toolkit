import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Icon, Skeleton } from "./components/ui";
import { useTheme, type ThemeChoice } from "./lib/theme";
import { ResultsProvider, useResults } from "./lib/useResults";
import Overview from "./pages/Overview";

const Analyze = lazy(() => import("./pages/Analyze"));
const Lens = lazy(() => import("./pages/Lens"));
const Audit = lazy(() => import("./pages/Audit"));
const Methods = lazy(() => import("./pages/Methods"));

const NAV = [
  { to: "/", label: "Overview", title: "Overview" },
  { to: "/analyze", label: "Analyze", title: "Analyze text" },
  { to: "/lens", label: "Orthography lens", title: "Orthography lens" },
  { to: "/audit", label: "Shortcut audit", title: "Shortcut audit" },
  { to: "/methods", label: "Methods and data", title: "Methods and data" },
];

function Shell() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const shownPath = useRef(loc.pathname);
  const [theme, setTheme] = useTheme();
  useEffect(() => {
    setOpen(false);
    const item = NAV.find((n) => n.to === loc.pathname);
    document.title = `${item ? item.title + " · " : ""}Hindi Corpus Toolkit`;
    // only after a real navigation (not on first load, and not on React's dev double-run of effects)
    if (shownPath.current === loc.pathname) return;
    shownPath.current = loc.pathname;
    // move focus to the new page's heading for keyboard and screen-reader users
    requestAnimationFrame(() => (mainRef.current?.querySelector("h1") as HTMLElement | null)?.focus?.());
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggleRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const nextTheme: Record<ThemeChoice, ThemeChoice> = { auto: "light", light: "dark", dark: "auto" };
  const themeName: Record<ThemeChoice, string> = { auto: "Auto", light: "Light", dark: "Dark" };
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand" aria-label="Hindi Corpus Toolkit, overview">
            <span className="hi-line" lang="hi">हिन्दी कॉर्पस टूलकिट</span>
            <span className="en-line">Hindi Corpus Toolkit</span>
          </NavLink>
          <button ref={toggleRef} className="nav-toggle" type="button" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
            <Icon name={open ? "close" : "menu"} /> Menu
          </button>
          <nav id="site-nav" className={`nav${open ? " open" : ""}`} aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"}>{n.label}</NavLink>
            ))}
          </nav>
          <button type="button" className="theme-toggle" onClick={() => setTheme(nextTheme[theme])}
            aria-label={`Colour theme: ${themeName[theme]}. Switch to ${themeName[nextTheme[theme]]}`} title="Light for a projector in a lit room">
            Theme: {themeName[theme]}
          </button>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={<div className="page"><Skeleton h="3rem" w="50%" /><div style={{ height: 16 }} /><Skeleton h="16rem" /></div>}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/lens" element={<Lens />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/methods" element={<Methods />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

function Footer() {
  const { data } = useResults();
  return (
    <footer className="footer">
      <span>Hindi Corpus Toolkit · Phase 1 corpus and Phase 2, “Reading the newsroom, not the news”</span>
      {data && <a href={data.repo_url}>Source code on GitHub</a>}
    </footer>
  );
}

function NotFound() {
  return (
    <div className="page">
      <h1 tabIndex={-1}>Page not found</h1>
      <p style={{ marginTop: 16 }}><NavLink to="/">Back to the overview</NavLink></p>
    </div>
  );
}

export default function App() {
  return (
    <ResultsProvider>
      <Shell />
    </ResultsProvider>
  );
}
