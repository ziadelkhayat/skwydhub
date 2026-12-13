// Keyboard access for a window drawn in place (the POS and Call Center windows over the menu, not a Radix dialog):
// focus moves into it when it opens (unless a field in it already took focus), Tab and Shift+Tab go round inside it,
// Escape closes it, and focus goes back
// to what had it before (the button that opened it) when it closes. Escape is left alone when something inside used it
// first (a list, a number bubble, a box that clears), and only the window on top closes.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const FOCUSABLE = "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

export function useWinKeys(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });
  useEffect(() => {
    const me = ref.current, before = document.activeElement as HTMLElement | null;
    if (me && !me.contains(document.activeElement)) me.focus({ preventScroll: true });
    const h = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const wins = document.querySelectorAll("[data-win]"); if (wins[wins.length - 1] !== me || !me) return;
      if (e.key === "Tab") {
        if (document.querySelector("[role=dialog]:not([data-win]), [role=alertdialog], [role=listbox], [role=menu]")) return;   // a Radix window or list above it keeps its own focus
        const all = [...me.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.getClientRects().length && !el.closest("[inert], [aria-hidden=true]"));
        if (!all.length) return; const first = all[0], last = all[all.length - 1], a = document.activeElement as HTMLElement | null;
        const out = !a || !me.contains(a);
        if (e.shiftKey ? out || a === first || a === me : out || a === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
        return;
      }
      if (e.key !== "Escape") return;
      setTimeout(() => { if (!e.defaultPrevented && me?.isConnected) close.current(); });   // after every other Escape handler has had its turn
    };
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("keydown", h);
      const a = document.activeElement;
      if (before?.isConnected && before !== document.body && (!a || a === document.body || me?.contains(a))) requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) before.focus({ preventScroll: true }); });
    };
  }, [ref]);
}
