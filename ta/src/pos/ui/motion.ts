// Touch motion for the POS and the Call Center (tablets: no hover, only taps, swipes and holds).
// Everything here watches the page and adds short animations; nothing changes what the screens do.
//  - quantities in the cart spring when they change; totals (data-roll) slide to their new amount (the old one slides out)
//  - Hold: the cart tucks away into the Hold button
//  - order cards (data-flip) glide to their new column; open orders that wait long pulse amber, then red (data-created, data-live)
// All of it is skipped when the tablet's Reduce Motion is on.

const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONEY = /(\d[\d,]*(?:\.\d+)?)/;   // the whole number, with or without thousands commas (900000 read as 900 made LBP amounts roll from the wrong value)
const pop = (el: Element | null | undefined, cls = "pos-bump") => { if (!el) return; el.classList.remove(cls); void (el as HTMLElement).offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 450); };

let started = false;
export function startMotion() {
  if (started || typeof document === "undefined") return; started = true;

  /* ---- Hold: the cart tucks away into the Hold button ---- */
  document.addEventListener("click", e => {
    const b = (e.target as HTMLElement | null)?.closest?.("button") as HTMLElement | null;
    if (b && /^\s*Hold\s*$/.test(b.textContent || "")) tuck(b);
  }, true);

  function tuck(btn: HTMLElement) {
    const cart = document.querySelector("[data-cart]") as HTMLElement | null; if (!cart || RM() || !cart.children.length) return;
    const r = cart.getBoundingClientRect(), b = btn.getBoundingClientRect(), c = cart.cloneNode(true) as HTMLElement;
    c.removeAttribute("data-cart"); c.className += " pos-tuck"; c.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    document.body.appendChild(c);
    c.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${b.left + b.width / 2 - (r.left + r.width / 2)}px,${b.top + b.height / 2 - (r.top + r.height / 2)}px) scale(.08)`, opacity: 0.2 }],
      { duration: 460, easing: "cubic-bezier(.5,0,.75,0)" }).onfinish = () => { c.remove(); pop(btn); };
  }

  /* ---- numbers that roll to their new value (totals) ---- */
  const mine = new WeakMap<Text, { v: string; to: number }>();
  // a money amount that changed: the new amount slides in (from below when it grows, from above when it drops); the old one is not shown
  function roll(node: Text, from: number, to: number, was: string) {
    const el = node.parentElement; if (RM() || from === to || !el || !was) return;
    el.animate([{ transform: `translateY(${to > from ? 70 : -70}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 340, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  const num = (s: string | null) => { const m = String(s || "").match(MONEY); return m ? parseFloat(m[1].replace(/,/g, "")) : null; };

  /* ---- watch the page ---- */
  const seen = new WeakMap<Text, string>(); let queued = false;
  new MutationObserver(ms => {
    for (const m of ms) {
      const el = (m.target.nodeType === 3 ? m.target.parentElement : m.target) as HTMLElement | null; if (!el?.closest) continue;
      const cart = el.closest("[data-cart]");
      if (cart) {
        // a changed quantity springs
        if (m.type === "characterData" || m.type === "childList") {
          const t = (el.textContent || "").trim();
          if (/^\d+×?$/.test(t)) pop(el);
        }
      }
      const rollBox = el.closest("[data-roll]");
      if (rollBox && m.type === "characterData") {   // the ≈ LBP amount slides like the others (the text itself is never changed, so it stays exact)
        const node = m.target as Text, st = mine.get(node);
        if (st && node.nodeValue === st.v) continue;   // our own step
        const prev = seen.get(node) ?? (m.oldValue || ""), a = num(prev), b = num(node.nodeValue);
        if (a != null && b != null && a >= 0 && b >= 0 && a !== b) roll(node, a, b, prev);
      }
    }
    // remember what every total shows now, and glide moved cards: once per frame, not on every change (that was the lag)
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false;
      document.querySelectorAll("[data-roll] *").forEach(e => e.childNodes.forEach(n => { if (n.nodeType === 3) { const st = mine.get(n as Text); seen.set(n as Text, st ? (st.to + "") : (n.nodeValue || "")); } }));
      if (document.querySelector("[data-flip]") || rects.size) flip(); }); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, characterDataOldValue: true });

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
