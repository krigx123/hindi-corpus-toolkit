import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export function PageHead({ hi, title, lede, children }: { hi: string; title: string; lede?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <p className="hi-title" lang="hi">{hi}</p>
        <h1 tabIndex={-1}>{title}</h1>
      </div>
      {lede && <p className="lede">{lede}</p>}
      {children}
    </header>
  );
}

export function Figure({ title, caption, controls, table, tableLabel = "Show the numbers as a table", note, children, id, level = 3 }: {
  level?: 2 | 3; title: ReactNode; caption?: ReactNode; controls?: ReactNode; table?: ReactNode; tableLabel?: string; note?: ReactNode; children: ReactNode; id?: string;
}) {
  return (
    <figure className="figure" id={id}>
      <div className="figure-head">
        <div>
          {level === 2 ? <h2 className="figure-title">{title}</h2> : <h3 className="figure-title">{title}</h3>}
          {caption && <p className="caption">{caption}</p>}
        </div>
        {controls && <div className="row">{controls}</div>}
      </div>
      {children}
      {note && <div className="chart-note">{note}</div>}
      {table && (
        <details>
          <summary>{tableLabel}</summary>
          {table}
        </details>
      )}
    </figure>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange, hideLabel }: {
  label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="seg-wrap" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className={hideLabel ? "visually-hidden" : "field-label"}>{label}</legend>
      <div className="seg">
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** WAI-ARIA tabs with arrow-key navigation. */
export function Tabs<T extends string>({ label, tabs, value, onChange, idBase }: {
  label: string; tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; idBase: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === value);
    let j = i;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    else return;
    e.preventDefault();
    onChange(tabs[j].id);
    refs.current[tabs[j].id]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map((t) => (
        <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} role="tab" id={`${idBase}-tab-${t.id}`}
          aria-selected={value === t.id} aria-controls={`${idBase}-panel-${t.id}`} tabIndex={value === t.id ? 0 : -1}
          onClick={() => onChange(t.id)} type="button">
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ idBase, id, children }: { idBase: string; id: string; children: ReactNode }) {
  return (
    <div className="tabpanel" role="tabpanel" id={`${idBase}-panel-${id}`} aria-labelledby={`${idBase}-tab-${id}`} tabIndex={0}>
      {children}
    </div>
  );
}

export function ErrorNote({ error, title = "Something went wrong" }: { error: unknown; title?: string }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="notice error" role="alert">
      <strong>{title}.</strong> <pre>{msg}</pre>
    </div>
  );
}

export function Skeleton({ h = "1.2em", w = "100%" }: { h?: string; w?: string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden="true" />;
}

export function Icon({ name, size = 18 }: { name: "arrow" | "down" | "download" | "upload" | "menu" | "external" | "close"; size?: number }) {
  const p = {
    arrow: "M4 12h15M13 6l6 6-6 6",
    down: "M12 4v15M6 13l6 6 6-6",
    download: "M12 4v11M7 10l5 5 5-5M5 20h14",
    upload: "M12 20V9M7 14l5-5 5 5M5 4h14",
    menu: "M4 7h16M4 12h16M4 17h16",
    external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
    close: "M6 6l12 12M18 6 6 18",
  }[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" aria-hidden="true">
      <path d={p} />
    </svg>
  );
}
