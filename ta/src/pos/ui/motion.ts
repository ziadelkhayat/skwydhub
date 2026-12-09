// Touch motion for the POS and the Call Center (tablets: no hover, only taps, swipes and holds).
// Everything here watches the page and adds short animations; nothing changes what the screens do.
//  - a tapped menu item's picture flies into the cart (data-cart), then the line flashes (pos-row-in)
//  - quantities in the cart spring when they change; totals (data-roll) roll to their new amount
//  - Hold: the cart tucks away into the Hold button
//  - order cards (data-flip) glide to their new column; open orders that wait long pulse amber, then red (data-created, data-live)
// All of it is skipped when the tablet's Reduce Motion is on.

const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONEY = /(\d[\d,]*(?:\.\d+)?)/;   // the whole number, with or without thousands commas (900000 read as 900 made LBP amounts roll from the wrong value)
const pop = (el: Element | null | undefined, cls = "pos-bump") => { if (!el) return; el.classList.remove(cls); void (el as HTMLElement).offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 450); };

let started = false;
export function startMotion() {
  if (started || typeof document === "undefined") return; started = true;

  /* ---- what was just tapped: a menu tile (its picture flies to the cart) ---- */
  let src: { r: DOMRect; img: string; txt: string; at: number } | null = null;
  document.addEventListener("click", e => {
    const t = e.target as HTMLElement | null; if (!t?.closest) return;
    const tile = t.closest(".pos-tiles > *") as HTMLElement | null;
    if (tile) { const im = tile.querySelector("img") as HTMLImageElement | null; src = { r: tile.getBoundingClientRect(), img: im?.currentSrc || im?.src || "", txt: "", at: Date.now() }; return; }
    // the Add button of an item's options window: the picture flies from there
    const add = t.closest("button") as HTMLElement | null;
    if (add && src && Date.now() - src.at < 120000 && /^\s*Add\b/.test(add.textContent || "")) { src = { ...src, r: add.getBoundingClientRect(), at: Date.now() }; return; }
    // Hold: the cart tucks away into the Hold button
    if (add && /^\s*Hold\s*$/.test(add.textContent || "")) tuck(add);
  }, true);

  function fly(to: Element) {
    if (!src || Date.now() - src.at > 1800 || RM()) { src = null; return; }
    const a = src.r, b = to.getBoundingClientRect(), s = Math.min(a.width, a.height, 96), img = src.img; src = null;
    if (!a.width || !b.width) return;
    const f = document.createElement("div"); f.className = "pos-fly";
    f.style.cssText = `left:${a.left + (a.width - s) / 2}px;top:${a.top + (a.height - s) / 2}px;width:${s}px;height:${s}px`;
    if (img) { const i = new Image(); i.src = img; f.appendChild(i); }
    document.body.appendChild(f);
    const dx = b.left + 40 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    f.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 50}px) scale(.65)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px,${dy}px) scale(.2)`, opacity: 0.25 }],
      { duration: 520, easing: "cubic-bezier(.45,0,.55,1)" }).onfinish = () => f.remove();
  }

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
  function roll(node: Text, from: number, to: number) {
    if (RM() || from === to) return;
    const txt = node.nodeValue || "", m = txt.match(MONEY); if (!m || m.index == null) return;
    const dec = (m[1].split(".")[1] || "").length, pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length), t0 = performance.now();
    const fmt = (v: number) => pre + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + post, last = fmt(to);
    mine.set(node, { v: fmt(from), to });
    const step = (t: number) => { const st = mine.get(node); if (!st || st.to !== to || node.nodeValue !== st.v) return;   // the screen changed it again: stop
      const k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 3), v = k >= 1 ? last : fmt(from + (to - from) * e); st.v = v; node.nodeValue = v; if (k < 1) requestAnimationFrame(step); else mine.delete(node); };
    node.nodeValue = fmt(from); requestAnimationFrame(step);
    setTimeout(() => { const st = mine.get(node); if (st && st.to === to && node.nodeValue === st.v) { node.nodeValue = last; mine.delete(node); } }, 520);   // always lands on the exact amount
  }
  const num = (s: string | null) => { const m = String(s || "").match(MONEY); return m ? parseFloat(m[1].replace(/,/g, "")) : null; };

  /* ---- watch the page ---- */
  const seen = new WeakMap<Text, string>(); let queued = false;
  new MutationObserver(ms => {
    for (const m of ms) {
      const el = (m.target.nodeType === 3 ? m.target.parentElement : m.target) as HTMLElement | null; if (!el?.closest) continue;
      const cart = el.closest("[data-cart]");
      if (cart) {
        // a line added or changed: the picture flies to it; a changed quantity springs
        if (m.type === "childList" && [...m.addedNodes].some(n => (n as HTMLElement).classList?.contains("pos-row-in"))) { const added = [...m.addedNodes].find(n => (n as HTMLElement).classList?.contains("pos-row-in")) as Element; fly(added); }
        else if (m.type === "characterData" || m.type === "childList") {
          const t = (el.textContent || "").trim();
          if (/^\d+×?$/.test(t)) { pop(el); const row = el.closest("[data-cart] > *"); if (row && src) fly(row); }
        }
      }
      const rollBox = el.closest("[data-roll]");
      if (rollBox && m.type === "characterData" && !el.closest("[data-noroll]")) {
        const node = m.target as Text, st = mine.get(node);
        if (st && node.nodeValue === st.v) continue;   // our own step
        const prev = seen.get(node) ?? (m.oldValue || ""), a = num(prev), b = num(node.nodeValue);
        if (a != null && b != null && a >= 0 && b >= 0 && a !== b) roll(node, a, b);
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
