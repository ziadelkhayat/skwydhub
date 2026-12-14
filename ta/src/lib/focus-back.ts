// Windows opened from code, not from a Radix Trigger, give Radix nowhere to put focus when they close,
// so it falls to the top of the page. This remembers what had focus when the window opened and puts focus
// back there on close (not into a text field, so a phone or tablet keyboard doesn't pop up).
import { useRef } from "react";

export function useFocusBack() {
  const r = useRef<HTMLElement | null>(null);
  return {
    remember: () => { const a = document.activeElement; r.current = a instanceof HTMLElement && a !== document.body ? a : null; },
    restore: (e: Event) => { e.preventDefault(); const t = r.current; r.current = null;
      if (t?.isConnected && !t.matches("input, textarea, select, [contenteditable]")) t.focus({ preventScroll: true }); },
  };
}

// for the shared Dialog and Drawer: the same, unless the page handles focus itself (its handler calls preventDefault)
export function useReturnFocus(onOpen?: (e: Event) => void, onClose?: (e: Event) => void) {
  const r = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: (e: Event) => { const a = document.activeElement; r.current = a instanceof HTMLElement && a !== document.body ? a : null; onOpen?.(e); },
    onCloseAutoFocus: (e: Event) => { onClose?.(e); const t = r.current; r.current = null; if (e.defaultPrevented) return;
      if (t?.isConnected && !t.matches("input, textarea, select, [contenteditable]")) { e.preventDefault(); t.focus({ preventScroll: true }); } },
  };
}
