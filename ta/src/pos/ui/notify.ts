// POS messages, drawn straight on the page (no stacked boxes):
//  B · right after a button tap: that button shakes and a short bubble points at it
//  A · otherwise: a small pill slides down at the top, gone in ~2s; swipe it up to dismiss; the same message again shows ×2 instead of a second box
//  C · bar(): the message rises over the bottom bar for 2s (connection changes)
//  banner(): a new order drops in at the top; tap opens it, swipe up dismisses
// The POS page is zoomed (html zoom), so screen positions are divided by it.
const zoom = () => parseFloat(getComputedStyle(document.documentElement).zoom || "1") || 1;
let lastTap: { el: HTMLElement; at: number } | null = null;
if (typeof document !== "undefined") document.addEventListener("pointerdown", e => {
  const b = (e.target as HTMLElement)?.closest?.("button, [role=button]") as HTMLElement | null; lastTap = b ? { el: b, at: Date.now() } : null; }, true);

// a message that stops an input: the box it is about shakes for a moment (the one being typed in, else the first one marked wrong)
export function nudge(el?: Element | null) {
  const a = document.activeElement as HTMLElement | null;
  const t = (el as HTMLElement | null) || (a && a.matches("input, textarea, select") ? a : null) || document.querySelector<HTMLElement>("[role=dialog] [aria-invalid=true], [aria-invalid=true]");
  if (!t) return false; t.classList.remove("pos-nudge"); void t.offsetWidth; t.classList.add("pos-nudge"); setTimeout(() => t.classList.remove("pos-nudge"), 450); return true;
}

function bubble(btn: HTMLElement, text: string) {
  document.querySelectorAll(".pos-bub").forEach(x => x.remove());
  btn.classList.remove("pos-nudge"); void btn.offsetWidth; btn.classList.add("pos-nudge"); setTimeout(() => btn.classList.remove("pos-nudge"), 450);
  const z = zoom(), r = btn.getBoundingClientRect(), d = document.createElement("div"); d.className = "pos-bub"; d.textContent = text; d.setAttribute("role", "status");
  document.body.appendChild(d);
  const w = d.offsetWidth, vw = document.documentElement.clientWidth / z, cx = (r.left + r.width / 2) / z, left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
  const above = r.top / z > 70, top = above ? r.top / z - d.offsetHeight - 10 : r.bottom / z + 10;
  d.style.left = left + "px"; d.style.top = top + "px"; d.style.setProperty("--tip", (cx - left) + "px"); d.classList.add(above ? "up" : "down");
  setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 200); }, Math.min(3200, 1400 + text.length * 25));
}

let pill: HTMLElement | null = null, pillN = 1, pillT: ReturnType<typeof setTimeout> | undefined;
function pillMsg(text: string) {
  const hide = () => { const p = pill; if (!p) return; p.classList.add("out"); setTimeout(() => p.remove(), 200); if (pill === p) pill = null; };
  if (pill && pill.isConnected && pill.dataset.t === text) { pillN++; (pill.querySelector(".n") as HTMLElement).textContent = "×" + pillN; (pill.querySelector(".n") as HTMLElement).hidden = false; }
  else {
    pill?.remove(); pillN = 1; const p = document.createElement("div"); p.className = "pos-pill"; p.dataset.t = text; p.setAttribute("role", "status");
    const s = document.createElement("span"); s.textContent = text; const n = document.createElement("span"); n.className = "n"; n.hidden = true; p.append(s, n);
    let y0: number | null = null;
    p.onpointerdown = e => { y0 = e.clientY; p.setPointerCapture(e.pointerId); };
    p.onpointermove = e => { if (y0 != null) p.style.transform = `translate(-50%, ${Math.min(0, e.clientY - y0) / zoom()}px)`; };
    p.onpointerup = e => { if (y0 != null && e.clientY - y0 < -15) hide(); else p.style.transform = ""; y0 = null; };
    document.body.appendChild(p); pill = p;
  }
  clearTimeout(pillT); pillT = setTimeout(hide, Math.min(4000, 1800 + text.length * 25));
}

// a plain message at the top (no tap bubble): the Call Center's "Order sent", "Draft saved"…
export const note = (text: string, variant?: string) => { void variant; pillMsg(text); };

export function bar(text: string) {
  const nav = document.querySelector<HTMLElement>("[data-bottom-bar]"); if (!nav) return pillMsg(text);
  nav.querySelectorAll(".pos-bar").forEach(x => x.remove());
  const m = document.createElement("div"); m.className = "pos-bar"; m.textContent = text; m.setAttribute("role", "status"); nav.appendChild(m);
  setTimeout(() => { m.classList.add("out"); setTimeout(() => m.remove(), 220); }, 2200);
}

export function banner(text: string, onOpen: () => void) {
  document.querySelectorAll(".pos-banner").forEach(x => x.remove());
  const b = document.createElement("div"); b.className = "pos-banner"; b.setAttribute("role", "status");
  const s = document.createElement("span"); s.textContent = text; const o = document.createElement("b"); o.textContent = "Open"; b.append(s, o);
  let y0: number | null = null, moved = false; const gone = () => { b.classList.add("out"); setTimeout(() => b.remove(), 220); };
  b.onpointerdown = e => { y0 = e.clientY; moved = false; b.setPointerCapture(e.pointerId); };
  b.onpointermove = e => { if (y0 == null) return; const d = e.clientY - y0; if (Math.abs(d) > 6) moved = true; b.style.transform = `translate(-50%, ${Math.min(0, d) / zoom()}px)`; };
  b.onpointerup = e => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (d < -25) return gone(); b.style.transform = ""; if (!moved) { gone(); onOpen(); } };
  document.body.appendChild(b); setTimeout(() => b.isConnected && gone(), 8000);
}

export const notify = (text: string, variant: "info" | "success" | "warning" | "error" = "info") => {
  void variant;
  const t = lastTap && Date.now() - lastTap.at < 800 && lastTap.el.isConnected ? lastTap.el : null; lastTap = null;
  if (t) return bubble(t, text);
  nudge(); pillMsg(text);
};

// a sale is done: a big green tick shows for a moment in the middle of the screen
export function saleTick() {
  const d = document.createElement("div"); d.className = "pos-tick"; d.setAttribute("aria-hidden", "true");
  d.innerHTML = '<span><svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1100);
}
