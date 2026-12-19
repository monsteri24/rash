const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(4000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto("file://" + path.resolve("../Rash-V2.html"));
    const rail = (name) => p.click('[title="' + name + '"]');
    await p.click("#welcomeNew");
    await p.fill("#answer", "hello.html");
    await p.press("#answer", "Enter");
    await p.fill("#editor", "<h2>Preview</h2>");
    await rail("Live Preview");
    await p.frameLocator("iframe").getByText("Preview").waitFor();
    await rail("Extension Marketplace");
    await p.getByText("Install", { exact: true }).first().click();
    await p.getByText("Insert Log value").click();
    assert.match(await p.inputValue("#editor"), /console.log/);
    await rail("Time Machine");
    await p.locator("#content input").fill("0");
    await p.getByText("Restore file", { exact: true }).click();
    assert.equal(await p.inputValue("#editor"), "");
    await rail("Focus sessions");
    await p.getByText("Start focus").click();
    assert.match(await p.innerText(".clock"), /Focus/);
    await rail("Subscriptions");
    await p.locator(".tier-1 .plan-action").click();
    await p.getByText("Card", { exact: true }).click();
    assert.match(await p.innerText(".checkout"), /No card data/);
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    console.log("PASS preview, extension, history, focus, checkout preview");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
