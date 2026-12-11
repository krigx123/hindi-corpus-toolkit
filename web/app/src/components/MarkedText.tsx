/* Invisible characters stay in the text (they change shaping, e.g. ZWJ makes a half form) and get a visible tag.
   Renders API segments (whole aksharas) with convention marks, or an akshara-level diff.
   The browser never splits text itself, so a highlight cannot break a conjunct or detach a matra. */
import type { DiffOp, Segment } from "../lib/api";
import { BY_KIND } from "../lib/conventions";

function Hidden({ names }: { names?: string[] }) {
  if (!names?.length) return null;
  return <>{names.map((n, i) => <span key={i} className="tag-hidden" aria-label={`hidden character ${n}`}>{n}</span>)}</>;
}

export function MarkedText({ segments, spotlight }: { segments: Segment[]; spotlight: string | null }) {
  return (
    <>
      {segments.map((s, i) => {
        if (!s.kinds.length) return <span key={i}>{s.text}</span>;
        const kinds = spotlight ? s.kinds.filter((k) => k === spotlight) : s.kinds;
        if (!kinds.length) return <span key={i}>{s.text}</span>;
        const title = kinds.map((k) => `${BY_KIND[k]?.label ?? k}: ${BY_KIND[k]?.rule ?? ""}`).join("\n");
        return (
          <span key={i} className={kinds.map((k) => `mk mk-${k}`).join(" ")} title={title} data-kind={kinds.join(" ")}>
            {s.text}
            <Hidden names={s.hidden} />
          </span>
        );
      })}
    </>
  );
}

/** Akshara-level diff. Deleted or inserted whitespace that would be invisible gets a "space" tag. */
export function DiffText({ ops, by = "normalisation" }: { ops: DiffOp[]; by?: string }) {
  const space = (t: string) => /^[ \t]+$/.test(t);
  return (
    <>
      {ops.map((o, i) => {
        if (o.op === "equal") return <span key={i}>{o.text}</span>;
        if (o.op === "delete") {
          return (
            <del key={i} className="diff-del" title={`Removed by ${by}`}>
              {o.text}{o.hidden?.length ? <Hidden names={o.hidden} /> : space(o.text) ? <Hidden names={["space"]} /> : null}
            </del>
          );
        }
        return <ins key={i} className="diff-ins" title={`Written by ${by}`}>{space(o.text) ? <>{o.text}<Hidden names={["space"]} /></> : o.text}</ins>;
      })}
    </>
  );
}
