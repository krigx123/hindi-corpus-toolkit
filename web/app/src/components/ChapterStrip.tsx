import { Link, NavLink } from "react-router-dom";
import { neighbours, type Chapter } from "../lib/routes";
import { Icon } from "./ui";

/** The chapter's stations as a short railway line under the top bar; "you are here" on the yellow plate. */
export function ChapterStrip({ chapter, path }: { chapter: Chapter; path: string }) {
  return (
    <nav className={`chapter-strip ${chapter.id}`} aria-label={`${chapter.label}: stations`}>
      <div className="chapter-inner">
        <p className="chapter-name"><span lang="hi">{chapter.hi}</span><span>{chapter.label}</span></p>
        <ol className="chapter-line">
          {chapter.stations.map((s) => (
            <li key={s.to} className={s.to === path ? "here" : undefined}>
              <NavLink to={s.to} end>
                <span className="cs-stop" aria-hidden="true" />
                <span className="cs-hi" lang="hi">{s.hi}</span>
                <span className="cs-en">{s.label}</span>
              </NavLink>
            </li>
          ))}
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
        <Link to={prev.to} className="ns prev"><span className="ns-dir">Previous station</span><span className="ns-name">{prev.label}</span></Link>
      ) : <span />}
      {next && (
        <Link to={next.to} className="ns next">
          <span className="ns-dir">Next station{note ? `: ${note}` : ""}</span>
          <span className="ns-name">{next.label} <Icon name="arrow" size={16} /></span>
        </Link>
      )}
    </nav>
  );
}
