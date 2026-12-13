// Windows on the ordering page open from code, not from a Radix Trigger, so Radix has nowhere to put focus when they close
// and it falls to the page. This remembers what had focus when the window opened and puts focus back there on close
// (not into a text field, so a phone keyboard doesn't pop up).
import { useRef } from "react";

export function useFocusBack() {
  const r = useRef<HTMLElement | null>(null);
  return {
    remember: () => { const a = document.activeElement; r.current = a instanceof HTMLElement && a !== document.body ? a : null; },
    restore: (e: Event) => { e.preventDefault(); const t = r.current; r.current = null;
      if (t?.isConnected && !t.matches("input, textarea, select, [contenteditable]")) t.focus({ preventScroll: true }); },
  };
}
