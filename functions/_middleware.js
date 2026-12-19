// order.skwydhub.com opens online ordering (/track/<link>: delivery tracking), dev.pos.skwydhub.com the POS web app (pos.html), admin.skwydhub.com the Skwyd Hub admin (React, ta/src/skwyd/admin), portal.skwydhub.com the back office (React).
// Each business's ordering page has its own address: order.skwydhub.com/<brand address> (set in Web Ordering).
// dev.pos.skwydhub.com is the test copy of the POS: it shows the dev build (branch foodics-look), whatever the live sites run.
// The dev build is served without a login at dev.portal.skwydhub.com (its pages.dev address asks for a Cloudflare Access login),
// so dev.pos takes its files from there: /pos is the POS page (pos.html), the rest (/assets/…) the same files.
const DEV_BUILD = "https://dev.portal.skwydhub.com";
export async function onRequest(ctx) {
  if (new URL(ctx.request.url).hostname === "dev.pos.skwydhub.com" && !ctx.request.url.startsWith(DEV_BUILD)) {
    const u = new URL(ctx.request.url), isFile = /\.[a-z0-9]+$/i.test(u.pathname);
    const path = !isFile && !u.pathname.startsWith("/pos-app") ? "/pos" : u.pathname;   // as below: every page address opens the POS (pos.html)
    const res = await fetch(new Request(DEV_BUILD + path + u.search, ctx.request), { redirect: "manual" });
    return new Response(res.body, res);
  }
  const url = new URL(ctx.request.url), host = url.hostname.replace(/^dev\./, "");   // dev.order / dev.admin / dev.portal work like the plain names
  const isFile = /\.[a-z0-9]+$/i.test(url.pathname);
  const isDevPos = url.hostname === "dev.pos.skwydhub.com";   // test copy of the POS in a browser; the real POS is the Android app
  let page = null;
  if (host.startsWith("order.") && !isFile) page = url.pathname.startsWith("/track/") ? "/track" : "/order-app";   // /track/<private link>: delivery tracking & rating; "/" and "/thewok" both open order-app.html (React), which reads the address
  else if (url.pathname === "/order.html") page = "/order-app";   // the old ordering page's address (printed table QR codes, shared links): opens the new page with the same ?brand=…&branch=…&table=…
  // admin.skwydhub.com: the React admin (the site's index.html opens it on this address)
  // dev.pos: the POS web app (Tremor, 16:10 tablet layout) from this same build; /pos-app/ still opens the older React Native web copy
  else if (isDevPos && !isFile && !url.pathname.startsWith("/pos-app")) page = "/pos";
  if (page && url.pathname !== page) {   // Cloudflare serves order-app.html at /order-app and track.html at /track; the address bar keeps the original path
    let slug = "";
    try { slug = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, "").split("/")[0] || "").toLowerCase(); } catch (e) {}   // a broken %-escape in the address: open the page without a brand icon
    url.pathname = page;
    const res = await ctx.env.ASSETS.fetch(new Request(url.toString(), ctx.request));
    const brandId = url.searchParams.get("brand"), own = slug && !["order", "order-app", "order.html"].includes(slug);   // the brand's address, or ?brand=<id> (table QR codes, old order.html links)
    if (page === "/order-app" && (own || brandId)) { try { return await brandIcon(res, own ? slug : "", brandId); } catch (e) {} }   // the icon is a nicety: if it can't be looked up, the page opens as is
    return res;
  }
  // a built file that isn't there (yet): Cloudflare would answer with the app's page, and /assets/* is kept a year by the browser,
  // so a visit during a deploy could stay a blank page. Answer "not found" without keeping it, so the next load gets the real file.
  if (url.pathname.startsWith("/assets/")) {
    const res = await ctx.next();
    if ((res.headers.get("content-type") || "").includes("text/html")) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
    return res;
  }
  return ctx.next();
}

// the brand's logo as the site icon (browser tab, tab overview, home screen): Safari only reads the icon that is in the page when it loads
const SB = "https://akrezmxgtorkuwxxctyk.supabase.co", SBK = "sb_publishable_tL62keD2HdovsMpI8XAkWg_TPdjaUVh";
// addresses are saved in lower case (letters, digits, dashes), so an exact match on the lower-cased address finds the brand
async function brandIcon(res, slug, brandId) {
  const get = async q => { const r = await fetch(SB + "/rest/v1/" + q, { headers: { apikey: SBK, Authorization: "Bearer " + SBK }, cf: { cacheTtl: 300, cacheEverything: true } }); return r.ok ? r.json() : null; };
  const b = await get("rpc/skwyd_public_brand?" + (brandId ? "p_brand=" + encodeURIComponent(brandId) : "p_slug=" + encodeURIComponent(slug)));   // that brand's name and logo only (2026-12-13 database update)
  if (!b || !b.id) return res;
  const logo = b.logo;
  if (!logo || !/^https:\/\//.test(logo)) return res;
  const esc = v => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return new HTMLRewriter()
    .on("head", { element(e) { e.prepend(`<link rel="icon" href="${esc(logo)}"><link rel="shortcut icon" href="${esc(logo)}">`, { html: true }); } })
    .on("link#atIcon", { element(e) { e.setAttribute("href", logo); } })
    .on("title", { element(e) { e.setInnerContent(b.name + " · Order online"); } })
    .on('meta[name="apple-mobile-web-app-title"]', { element(e) { e.setAttribute("content", b.name); } })
    .transform(res);
}
