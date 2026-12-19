const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  let browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      acceptDownloads: true,
      viewport: { width: 1200, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("file://" + path.resolve(__dirname, "../src/index.html"));
    await page.screenshot({ path: "/tmp/rash-welcome.png" });

    await page.click("#welcomeNew");
    await page.fill("#answer", "main.rs");
    await page.click("#accept");
    await page
      .locator("#editor")
      .fill('fn main() {\n    println!("Hello, Rash!");\n}');
    assert.equal(
      await page.locator("#highlight .keyword").first().textContent(),
      "fn",
    );
    assert.equal(await page.locator("#numbers").textContent(), "1\n2\n3");
    await page.keyboard.press("Control+f");
    await page.locator("#query").fill("Hello");
    await page.locator("#next").click();
    assert.equal(await page.locator("#matches").textContent(), "1 match");
    await page.click("#closeSearch");
    let downloadPromise = page.waitForEvent("download");
    await page.click("#save");
    let download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "main.rs");
    await page.screenshot({ path: "/tmp/rash-editor.png" });
    await page.locator("#filePick").setInputFiles({
      name: "second.py",
      mimeType: "text/plain",
      buffer: Buffer.from('print("hello")'),
    });
    await page.waitForFunction(
      () => document.querySelector("#editor").value === 'print("hello")',
    );
    assert.equal(await page.locator(".tab").count(), 2);
    await page.getByRole("tab", { name: "main.rs" }).click();
    assert.match(await page.locator("#editor").inputValue(), /Hello, Rash/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: new file, highlighting, line numbers, search, download, open file, tabs; no JS errors",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
