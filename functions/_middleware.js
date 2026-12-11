// order.skwydhub.com opens online ordering (/track/<link>: delivery tracking), dev.pos.skwydhub.com the POS web app (pos.html from the tremor-all build), admin.skwydhub.com the Skwyd Hub admin (React, ta/src/skwyd/admin), portal.skwydhub.com the back office (React).
// Each business's ordering page has its own address: order.skwydhub.com/<brand address> (set in Web Ordering).
export async function onRequest(ctx) {
  const url = new URL(ctx.request.url), host = url.hostname.replace(/^dev\./, "");   // dev.order / dev.admin / dev.portal work like the plain names
  const isFile = /\.[a-z0-9]+$/i.test(url.pathname);
  const isDevPos = url.hostname === "dev.pos.skwydhub.com";   // test copy of the POS in a browser; the real POS is the Android app
  let page = null;
  if (host.startsWith("order.") && !isFile) page = url.pathname.startsWith("/track/") ? "/track" : "/order-app";   // /track/<private link>: delivery tracking & rating; "/" and "/thewok" both open order-app.html (React), which reads the address
  else if (url.pathname === "/order.html") page = "/order-app";   // the old ordering page's address (printed table QR codes, shared links): opens the new page with the same ?brand=…&branch=…&table=…
  // admin.skwydhub.com: the React admin (the site's index.html opens it on this address)
  // dev.pos: the POS web app (Tremor, 16:10 tablet layout) from the tremor-all build; /pos-app/ still opens the older React Native web copy
  else if (isDevPos && !url.pathname.startsWith("/pos-app")) {
    const src = new URL(url.pathname === "/" ? "/pos.html" : url.pathname, "https://tremor-all.skwydhub.pages.dev");
    src.search = url.search;
    const r = await fetch(new Request(src.toString(), ctx.request));
    return new Response(r.body, r);
  }
  if (page && url.pathname !== page) {   // Cloudflare serves order-app.html at /order-app and track.html at /track; the address bar keeps the original path
    let slug = "";
    try { slug = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, "").split("/")[0] || "").toLowerCase(); } catch (e) {}   // a broken %-escape in the address: open the page without a brand icon
    url.pathname = page;
    const res = await ctx.env.ASSETS.fetch(new Request(url.toString(), ctx.request));
    if (page === "/order-app" && slug && !["order", "order-app", "order.html"].includes(slug)) { try { return await brandIcon(res, slug, url.searchParams.get("brand")); } catch (e) {} }   // the icon is a nicety: if it can't be looked up, the page opens as is
    return res;
  }
  return ctx.next();
}

// the brand's logo as the site icon (browser tab, tab overview, home screen): Safari only reads the icon that is in the page when it loads
const SB = "https://akrezmxgtorkuwxxctyk.supabase.co", SBK = "sb_publishable_tL62keD2HdovsMpI8XAkWg_TPdjaUVh";
// addresses are saved in lower case (letters, digits, dashes), so an exact match on the lower-cased address finds the brand
async function brandIcon(res, slug, brandId) {
  const get = async q => { const r = await fetch(SB + "/rest/v1/" + q, { headers: { apikey: SBK, Authorization: "Bearer " + SBK }, cf: { cacheTtl: 300, cacheEverything: true } }); return r.ok ? r.json() : []; };
  const b = (await get("brands?select=id,name&deleted=not.is.true&" + (brandId ? "id=eq." + encodeURIComponent(brandId) : "slug=eq." + encodeURIComponent(slug))))[0];
  if (!b) return res;
  const st = (await get("settings?select=data&id=eq." + encodeURIComponent("online_" + b.id)))[0];
  const logo = st?.data?.theme?.logo;
  if (!logo || !/^https:\/\//.test(logo)) return res;
  const esc = v => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return new HTMLRewriter()
    .on("head", { element(e) { e.prepend(`<link rel="icon" href="${esc(logo)}"><link rel="shortcut icon" href="${esc(logo)}">`, { html: true }); } })
    .on("link#atIcon", { element(e) { e.setAttribute("href", logo); } })
    .on("title", { element(e) { e.setInnerContent(b.name + " · Order online"); } })
    .on('meta[name="apple-mobile-web-app-title"]', { element(e) { e.setAttribute("content", b.name); } })
    .transform(res);
}
