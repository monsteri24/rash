const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    headless: true,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto("file://" + path.resolve(process.argv[2] || "src/index.html"));
    await p.click("#settingsToggle");
    await p.selectOption("#autoChoice","5");
    await p.selectOption("#themeChoice","Ocean");
    assert.equal(await p.locator('input[type=color],kbd,#sample,.sidehelp').count(),0);
    await p.click("#showPlans");
    assert.equal(
      await p.locator("#subscriptions").evaluate((e) => e.open),
      true,
    );
    assert.deepEqual(await p.locator(".plan-amount").allTextContents(), ["0,00 €","5,99 €","11,99 €","94,99 €"]);
    await p.click("#yearlyPlans");
    assert.deepEqual(await p.locator(".plan-amount").allTextContents(),["0,00 €","71,88 €","143,88 €"]);
    assert.equal(await p.locator(".tier-3").count(),0);
    for(const [tier,price] of [[1,"275,88"],[2,"515,88"]]){
      await p.click(".tier-"+tier+" .plan-action");
      await p.selectOption(".checkout select","Family & Friends");
      assert.ok((await p.innerText(".checkout-total")).includes(price));
      await p.keyboard.press("Escape");
    }
    await p.click("#monthlyPlans");
    await p.click(".tier-1 .plan-action");
    await p.selectOption(".checkout select","Family & Friends");
    assert.match(await p.innerText(".checkout-total"),/22,99/);
    await p.keyboard.press("Escape");
    await p.fill("#extraSeats", "25");
    assert.equal(
      await p.locator(".plan-amount").last().innerText(),
      "124,99 €",
    );
    assert.equal(await p.locator(".seat-total").innerText(), "100 users total");
    await p.fill("#extraSeats", "26");
    assert.equal(
      await p.locator(".plan-amount").last().innerText(),
      "126,24 €",
    );
    await p.fill("#extraSeats", "-1");
    assert.equal(await p.locator(".plan-amount").last().innerText(), "—");
    await p.fill("#extraSeats", "0");
    await p.screenshot({ path: "/tmp/rash-v2-groups.png" });
    await p.click("#backSettings");
    assert.equal(
      await p.locator("#settingsDialog").evaluate((e) => e.open),
      true,
    );
    await p.click("#showPlans");
    await p.keyboard.press("Escape");
    assert.equal(
      await p.locator("#subscriptions").evaluate((e) => e.open),
      false,
    );
    await p.setViewportSize({ width: 640, height: 420 });
    await p.click("#settingsToggle");
    await p.click("#showPlans");
    assert.ok(
      await p
        .locator("#subscriptions")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: plan categories, all prices, seat estimates, invalid input, navigation and responsive layout",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
