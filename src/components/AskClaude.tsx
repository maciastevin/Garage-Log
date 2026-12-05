import { DialogKeys } from "./DialogKeys";
import { useEffect, useRef, useState } from "react";
import { useData } from "../data/store";
import { CloseIcon } from "./Icons";

/**
 * Note for Claude, opened from the header icon on every screen. It used to sit at the bottom of Today,
 * where it got cut off behind the tab bar.
 */
// Kept between opens so a stray tap on the backdrop doesn't throw away a half-written note.
let draft = "";

export function AskClaudeSheet({ onClose }: { onClose: () => void }) {
  const { state, actions } = useData();
  const [text, setTextState] = useState(draft);
  const setText = (v: string) => { draft = v; setTextState(v); };
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const open = state.requests.filter((r) => r.status !== "done" && !r.text.startsWith("Plan changed in the app")).length;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await actions.addRequest(text.trim());
      setText("");
      setSent(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="menu-scrim" onClick={onClose}>
      <form className="ask-sheet" role="dialog" aria-modal="true" aria-label="Note for Claude" onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <DialogKeys onClose={onClose} />
        <div className="row-between">
          <h2>Note for Claude</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>
        <p className="muted">Claude reads it next time you say "check the Garage Log" in chat. Nothing in the app waits on it.</p>
        <textarea
          ref={input}
          rows={3}
          className="note"
          aria-label="Your note for Claude"
          value={text}
          onChange={(e) => { setText(e.target.value); setSent(false); }}
          placeholder="e.g. My shoulder is sore, adjust Thursday"
        />
        <div className="row-between">
          <span className="muted ask-status" role="status">
            {sent ? "Saved. Ask Claude to check the Garage Log." : open > 0 ? `${open} note${open === 1 ? "" : "s"} waiting for Claude` : ""}
          </span>
          <button type="submit" disabled={!text.trim() || busy}>{busy ? "Saving…" : "Send"}</button>
        </div>
      </form>
    </div>
  );
}
