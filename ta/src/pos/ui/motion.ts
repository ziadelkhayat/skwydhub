// Touch motion for the POS and the Call Center (tablets: no hover, only taps, swipes and holds).
// Everything here watches the page and adds short animations; nothing changes what the screens do.
//  - order cards (data-flip) glide to their new column; open orders that wait long pulse amber, then red (data-created, data-live)
// All of it is skipped when the tablet's Reduce Motion is on.

const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let started = false;
export function startMotion() {
  if (started || typeof document === "undefined") return; started = true;

  /* ---- watch the page: order cards that moved glide (once per frame, not on every change) ---- */
  let queued = false;
  new MutationObserver(() => {
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (document.querySelector("[data-flip]") || rects.size) flip(); }); }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---- order cards glide to their new place ---- */
  let rects = new Map<string, DOMRect>();
  function flip() {
    const now = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>("[data-flip]").forEach(el => { const id = el.dataset.flip!, r = el.getBoundingClientRect(); now.set(id, r);
      const o = rects.get(id); if (!o || RM() || !r.width) return; const dx = o.left - r.left, dy = o.top - r.top;
      if (Math.abs(dx) > 40 && Math.abs(dx) < innerWidth) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" }); });
    rects = now;
  }
  addEventListener("scroll", () => { rects = new Map(); }, true);

  /* ---- open orders that wait: amber after 15 minutes, red after 25 ---- */
  const late = () => document.querySelectorAll<HTMLElement>("[data-created][data-live]").forEach(el => { const min = (Date.now() - +new Date(el.dataset.created!)) / 60000;
    const v = el.dataset.live !== "1" || !(min >= 15) ? "" : min >= 25 ? "red" : "amber"; if ((el.dataset.late || "") !== v) { if (v) el.dataset.late = v; else delete el.dataset.late; } });
  setInterval(late, 20000); setTimeout(late, 1500);   // checked every 20 s (not on every page change)
}
