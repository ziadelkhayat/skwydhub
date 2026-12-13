// Touch motion for the POS and the Call Center (tablets: no hover, only taps, swipes and holds).
// Everything here watches the page and adds short animations; nothing changes what the screens do.
//  - open orders that wait long pulse amber, then red (data-created, data-live)
// All of it is skipped when the tablet's Reduce Motion is on.

let started = false;
export function startMotion() {
  if (started || typeof document === "undefined") return; started = true;

  /* ---- open orders that wait: amber after 15 minutes, red after 25 ---- */
  const late = () => document.querySelectorAll<HTMLElement>("[data-created][data-live]").forEach(el => { const min = (Date.now() - +new Date(el.dataset.created!)) / 60000;
    const v = el.dataset.live !== "1" || !(min >= 15) ? "" : min >= 25 ? "red" : "amber"; if ((el.dataset.late || "") !== v) { if (v) el.dataset.late = v; else delete el.dataset.late; } });
  setInterval(late, 20000); setTimeout(late, 1500);   // checked every 20 s (not on every page change)
}
