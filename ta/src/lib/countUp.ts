// Bento motion for the portal and admin: a page's headline numbers ([data-count]) count up to their value when they first show.
// It changes only the text node's value for a moment and always lands on the exact text the page rendered; if the page
// changes the number meanwhile, it stops. Nothing runs when the device asks for reduced motion.
const NUM = /-?\d[\d,]*(?:\.\d+)?/;
const done = new WeakSet<Text>();
function run(node: Text) {
  const txt = node.nodeValue || "", m = txt.match(NUM); if (!m || m.index == null) return;
  const to = parseFloat(m[0].replace(/,/g, "")); if (!isFinite(to) || to === 0) return;
  const dec = (m[0].split(".")[1] || "").length, comma = m[0].includes(",") || Math.abs(to) >= 1000;
  const pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length), t0 = performance.now();
  const fmt = (v: number) => pre + (comma ? v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec)) + post;
  let mine = fmt(0); node.nodeValue = mine;
  const step = (t: number) => {
    if (node.nodeValue !== mine) return;   // the page changed it: leave it
    const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3);
    mine = k >= 1 ? txt : fmt(to * e); node.nodeValue = mine; if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
let started = false;
export function startCountUp() {
  if (started || typeof document === "undefined") return; started = true;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let queued = false;
  const scan = () => { queued = false;
    document.querySelectorAll<HTMLElement>(".portal [data-count]").forEach(el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n: Node | null;
      while ((n = w.nextNode())) { const t = n as Text; if (done.has(t) || !NUM.test(t.nodeValue || "")) continue; done.add(t); run(t); }
    }); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
}
