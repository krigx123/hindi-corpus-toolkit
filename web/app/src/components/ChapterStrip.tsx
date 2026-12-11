import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { neighbours, type Chapter } from "../lib/routes";
import { Icon } from "./ui";

/** The chapter's stations as a short railway line under the top bar; hanging from one bar; "you are here" is marigold. */
export function ChapterStrip({ chapter, path }: { chapter: Chapter; path: string }) {
  const line = useRef<HTMLOListElement>(null);
  const [fade, setFade] = useState("");
  // on a phone the line scrolls sideways: bring "you are here" into view, and fade only the edges with more line
  useEffect(() => {
    const ol = line.current;
    if (!ol) return;
    const here = ol.querySelector<HTMLElement>("li.here");
    if (here && ol.scrollWidth > ol.clientWidth) ol.scrollLeft = here.offsetLeft - (ol.clientWidth - here.offsetWidth) / 2;
    const upd = () => setFade(`${ol.scrollLeft > 2 ? " fade-l" : ""}${ol.scrollLeft + ol.clientWidth < ol.scrollWidth - 2 ? " fade-r" : ""}`);
    upd();
    ol.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", upd);
    return () => { ol.removeEventListener("scroll", upd); window.removeEventListener("resize", upd); };
  }, [path]);
  return (
    <nav className={`chapter-strip ${chapter.id}`} aria-label={`${chapter.label}: stations`}>
      <div className="chapter-inner">
        <p className="chapter-name"><span lang="hi">{chapter.hi}</span><span>{chapter.label}</span></p>
        <ol className={`chapter-line${fade}`} ref={line}>
          {chapter.stations.map((s) => (
            <li key={s.to} className={s.to === path ? "here" : undefined}>
              <NavLink to={s.to} end>
                <span className="cs-stop" aria-hidden="true" />
                <span className="cs-hi" lang="hi">{s.hi}</span>
                <span className="cs-en">{s.label}</span>
              </NavLink>
            </li>
          ))}
          {chapter.id === "p2" && (
            <li className="terminus">
              <Link to="/methods"><span className="cs-stop" aria-hidden="true" /><span className="cs-hi" lang="hi">अंतिम स्टेशन</span><span className="cs-en">End of the line: Methods</span></Link>
            </li>
          )}
        </ol>
      </div>
    </nav>
  );
}

/** Previous / next station at the foot of a chapter page. */
export function NextStation({ path, note }: { path: string; note?: string }) {
  const { prev, next } = neighbours(path);
  return (
    <nav className="next-station" aria-label="Along the route">
      {prev ? (
        <Link to={prev.to} className="ns prev"><span className="ns-dir">Previous station{prev.to === "/analyze" ? ", end of Phase 1" : ""}</span><span className="ns-name">{prev.label}</span></Link>
      ) : <span />}
      {next ? (
        <Link to={next.to} className="ns next">
          <span className="ns-dir">Next station{note ? `: ${note}` : ""}</span>
          <span className="ns-name">{next.label} <Icon name="arrow" size={16} /></span>
        </Link>
      ) : (
        <Link to="/methods" className="ns next">
          <span className="ns-dir">End of the line: how every number was tested</span>
          <span className="ns-name">Methods and data <Icon name="arrow" size={16} /></span>
        </Link>
      )}
    </nav>
  );
}
