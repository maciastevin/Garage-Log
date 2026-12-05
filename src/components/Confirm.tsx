import { useEffect, useRef } from "react";

/**
 * The one "are you sure?" (DESIGN.md §5.6): a question, then [action] [Keep]. Replaces its trigger in place.
 * Focus lands on Keep, the safe choice. `danger` (default) makes the action rust; otherwise it's the screen's primary.
 */
export function Confirm({
  question,
  action,
  onConfirm,
  onKeep,
  keepLabel = "Keep",
  danger = true,
  busy = false,
  compact = false,
}: {
  question: string;
  action: string;
  onConfirm: () => void;
  onKeep: () => void;
  keepLabel?: string;
  danger?: boolean;
  busy?: boolean;
  /** Inside a list row: no box, just the question and the two buttons. */
  compact?: boolean;
}) {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus({ preventScroll: true }), []);
  return (
    <div className={compact ? "confirm-inline compact" : "confirm-inline"} role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="actions">
        <button className={danger ? "danger" : "primary"} disabled={busy} onClick={onConfirm}>{action}</button>
        <button ref={keep} onClick={onKeep}>{keepLabel}</button>
      </div>
    </div>
  );
}
