// Drag and drop with a finger: the back office sorts with the browser's own drag and drop (draggable + dragstart/dragenter/dragover/drop),
// which phones and tablets don't fire for touch. Here a long press (300 ms) on a draggable element starts the same drag events,
// moving the finger sends dragenter/dragover to what is under it, and lifting it sends drop and dragend. A quick swipe still scrolls.
const HOLD = 300;

export function installTouchDnd() {
  if (typeof window === "undefined" || !("ontouchstart" in window)) return;
  let src: HTMLElement | null = null, over: Element | null = null, timer = 0, active = false, sx = 0, sy = 0;
  let dt: DataTransfer | null = null;
  const mkDt = () => { try { return new DataTransfer(); } catch { const d: Record<string, string> = {};
    return { setData: (k: string, v: string) => { d[k] = v; }, getData: (k: string) => d[k] || "", clearData: () => {}, effectAllowed: "move", dropEffect: "move", setDragImage: () => {}, types: [], files: [], items: [] } as unknown as DataTransfer; } };
  const fire = (el: Element | null, type: string, t: Touch) => {
    if (!el) return;
    const e = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperties(e, { dataTransfer: { value: dt }, clientX: { value: t.clientX }, clientY: { value: t.clientY }, pageX: { value: t.pageX }, pageY: { value: t.pageY } });
    el.dispatchEvent(e);
  };
  const reset = () => { clearTimeout(timer); if (src) src.style.opacity = ""; src = null; over = null; active = false; dt = null; };

  document.addEventListener("touchstart", e => {
    const el = (e.target as Element | null)?.closest?.("[draggable=true]") as HTMLElement | null;
    if (!el || e.touches.length > 1) return;
    const t = e.touches[0]; src = el; sx = t.clientX; sy = t.clientY;
    timer = window.setTimeout(() => { if (!src) return; active = true; dt = mkDt(); src.style.opacity = "0.5"; navigator.vibrate?.(10); fire(src, "dragstart", t); }, HOLD);
  }, { passive: true });

  document.addEventListener("touchmove", e => {
    if (!src) return;
    const t = e.touches[0];
    if (!active) { if (Math.hypot(t.clientX - sx, t.clientY - sy) > 8) reset(); return; }   // moved before the hold: it's a scroll
    e.preventDefault();
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (el && el !== over) { fire(over, "dragleave", t); over = el; fire(el, "dragenter", t); }
    fire(el, "dragover", t);
  }, { passive: false });

  const end = (e: TouchEvent) => {
    if (src && active) { const t = e.changedTouches[0]; const el = document.elementFromPoint(t.clientX, t.clientY); fire(el, "drop", t); fire(src, "dragend", t); e.preventDefault(); }
    reset();
  };
  document.addEventListener("touchend", end, { passive: false });
  document.addEventListener("touchcancel", () => reset());
  // a long press on a draggable item shouldn't open the phone's text / link menu
  document.addEventListener("contextmenu", e => { if (active || (e.target as Element | null)?.closest?.("[draggable=true]")) e.preventDefault(); });
}
