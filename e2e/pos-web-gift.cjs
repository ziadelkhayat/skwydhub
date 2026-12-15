// The web POS (ta/pos.html, the Android POS) in Chromium against mock.cjs: the same gift card flow as pos-tablet-gift.cjs:
// sell a 50 gift card, pay a 30 sale with it, return one item to the card (manager PIN). Screenshots each step.
//   cd ta && npm run build
//   node e2e/pos-web-gift.cjs ta/dist [screenshot folder]
// Needs Playwright with Chromium (require("playwright")); it is not a dependency of the apps.
const path = require("path"), os = require("os");
const { chromium } = require("playwright");
const { serve, database, mockSupabase, activate, helpers, watchErrors } = require("./mock.cjs");
const DIST = path.resolve(process.argv[2] || ""), OUT = path.resolve(process.argv[3] || path.join(os.tmpdir(), "pos-web-gift"));
if (!process.argv[2]) { console.error("usage: node e2e/pos-web-gift.cjs <ta build folder> [screenshot folder]"); process.exit(2); }

(async () => {
  const site = await serve(DIST, "pos.html"), db = database(), browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errs = watchErrors(page);
  const { shot, tap, maybe, pin, check } = helpers(page, OUT);
  try {
    await mockSupabase(page, db); await activate(page, site.url + "/pos.html");
    await page.getByText("1", { exact: true }).last().waitFor({ timeout: 20000 }); await shot("pin-sign-in");
    await pin(); await page.getByText("Home", { exact: true }).last().waitFor({ timeout: 8000 }); await shot("register");
    check("the register marks itself for the customer display", db.T.devices[0].settings?.cds === true, db.T.devices[0].settings);
    // 1. sell a 50 gift card, paid by card
    await tap("Home"); await shot("home"); await tap("Sell Gift Card"); await tap("Gift Card 50");
    await page.getByPlaceholder("The code on the card").fill("GIFT-1234"); await maybe("return"); await shot("sell-gift-card");
    await maybe("Add to Order"); await shot("in-cart"); await tap("TOTAL"); await shot("pay");
    await tap("Card"); await tap("Complete Sale"); await shot("gift-card-sold"); await maybe("New Order");
    check("the card is issued with 50", db.ledger.some(l => l.code === "GIFT1234" && l.kind === "issue" && l.amount === 50), db.ledger);
    // 2. a 30 sale paid with it (the code typed another way)
    await tap("Food"); await tap("Burger"); await tap("Fries"); await shot("cart-30");
    await tap("TOTAL"); await tap("Gift Card"); await page.getByPlaceholder(/code/i).last().fill("gift 1234"); await page.getByRole("button", { name: /^Check/ }).last().click(); await page.getByText("Balance after", { exact: false }).last().waitFor({ timeout: 8000 }); await shot("pay-with-gift-card");
    await tap("Complete Sale"); await shot("paid-with-gift-card"); await maybe("New Order");
    const sale = db.T.orders.find(o => o.status === "closed" && o.payment?.giftCode === "GIFT1234");
    check("the sale is saved paid by the card", sale && +sale.total === 30, db.T.orders.map(o => [o.status, o.total, o.payment]));
    check("30 redeemed once, for that order", db.ledger.filter(l => l.kind === "redeem").length === 1 && db.ledger.some(l => l.kind === "redeem" && l.amount === -30 && l.order === sale.id), db.ledger);
    check("20 left on the card", db.balance("GIFT1234") === 20, db.balance("GIFT1234"));
    // 3. return the fries: back to the card, after a manager's PIN
    await tap("Orders"); await shot("orders"); await tap("USD 30.00"); await shot("order");
    await page.keyboard.press("Escape"); await tap("Return");
    await page.getByText("Fries", { exact: true }).first().click(); await page.getByText(/^Other/).first().click(); await page.waitForTimeout(400);
    await page.keyboard.type("Customer changed mind"); await maybe("return"); await shot("return");
    await page.getByRole("button", { name: "Return", exact: true }).last().click(); await page.waitForTimeout(800); await shot("approve-return");
    await pin(); await page.waitForTimeout(800); await shot("returned");
    const ret = db.T.orders.find(o => o.status === "refund");
    check("the return is saved: 10 back to the card, linked to the sale", ret && +ret.total === -10 && ret.payment?.giftCode === "GIFT1234" && JSON.stringify(ret).includes(sale.id), ret);
    check("no errors on the page", errs.length === 0, errs);
    console.log("all passed; screenshots in " + OUT);
  } catch (e) {
    await page.screenshot({ path: path.join(OUT, "zz-failed.png") }).catch(() => {});
    console.error("FAILED: " + e.message.slice(0, 500)); process.exitCode = 1;
  } finally { await browser.close(); site.close(); }
})();
