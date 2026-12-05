import { useEffect, useRef } from "react";

/**
 * Standard dialog behaviour (DESIGN.md §5.5), added by rendering <DialogKeys onClose={…} /> as the first child of any
 * role="dialog" / "alertdialog" element:
 * - Escape closes the top dialog; the phone's Back button / gesture closes it too (one history entry while any is open).
 * - Focus moves into the dialog on open, Tab stays inside it, and focus returns to the opener on close.
 * - The page behind doesn't scroll while a dialog is open.
 */

type Entry = { close: () => void; el: HTMLElement };
const stack: Entry[] = [];
let pushed = false; // a history entry stands for "some dialog is open"
let ignorePops = 0; // pops we caused ourselves
let savedOverflow = "";
let listening = false;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function syncHistory() {
  // Deferred so a dialog that opens as another closes (menu → Settings) reuses the same entry.
  setTimeout(() => {
    try {
      if (stack.length && !pushed) {
        history.pushState({ ...(history.state ?? {}), gl_dialog: true }, "");
        pushed = true;
      } else if (!stack.length && pushed) {
        pushed = false;
        ignorePops++;
        history.back();
      }
    } catch {
      /* history can be locked inside some frames: Escape and the close buttons still work */
    }
  }, 0);
}

function onPop() {
  if (ignorePops > 0) {
    ignorePops--;
    return;
  }
  if (!pushed) return;
  pushed = false;
  stack[stack.length - 1]?.close();
  syncHistory(); // still a dialog underneath: keep a Back entry for it
}

function onKey(e: KeyboardEvent) {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (e.key === "Escape") {
    e.preventDefault();
    top.close();
    return;
  }
  if (e.key !== "Tab") return;
  const items = [...top.el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!items.length) {
    e.preventDefault();
    top.el.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !top.el.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !top.el.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}

export function DialogKeys({ onClose }: { onClose: () => void }) {
  const mark = useRef<HTMLSpanElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = mark.current?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');
    if (!el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const entry: Entry = { close: () => close.current(), el };
    if (!listening) {
      // Attached once: our own history.back() fires popstate after the last dialog has gone.
      window.addEventListener("popstate", onPop);
      document.addEventListener("keydown", onKey);
      listening = true;
    }
    if (!stack.length) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    stack.push(entry);
    syncHistory();
    // Focus the dialog itself (not its first field), so no keyboard pops up; autofocus fields keep their focus.
    if (!el.contains(document.activeElement)) {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      if (!stack.length) document.body.style.overflow = savedOverflow;
      syncHistory();
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return <span ref={mark} hidden />;
}
