import { useId, useState } from "react";
import { TERMS, type Term } from "../data/glossary";

/** "What's a max test?": a quiet link that opens the term's one-line definition in place. */
export function WhatsThis({ term, label }: { term: Term; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const t = TERMS[term];
  return (
    <span className="whats-this">
      <button type="button" className="link-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label ?? t.ask}
      </button>
      {open && <span id={id} className="whats-this-text">{t.text}</span>}
    </span>
  );
}
