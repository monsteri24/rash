const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    headless: true,
  });
  try {
    const p = await browser.newPage({ acceptDownloads: true });
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.setDefaultTimeout(4000);
    await p.goto("file://" + path.resolve(process.argv[2] || "src/index.html"));
    await p.evaluate(() => makeDoc("main.rs","fn main() {\n    let languages = [];\n    for language in languages {}\n}"));
    await p.click("#find");
    await p.fill("#query", "language");
    await p.fill("#replacement", "tool");
    await p.click("#all");
    assert.ok((await p.inputValue("#editor")).includes("for tool in tools"));
    await p.click("#closeSearch");
    await p.keyboard.press("Control+z");
    assert.ok(
      (await p.inputValue("#editor")).includes("for language in languages"),
    );

    await p.keyboard.press("Control+g");
    await p.fill("#answer", "3");
    await p.click("#accept");
    await p.waitForFunction(() =>
      document.getElementById("position").textContent.includes("Ln 3"),
    );
    assert.match(await p.innerText("#position"), /Ln 3,/);
    await p.locator("#filePick").setInputFiles({
      name: "one.py",
      mimeType: "text/plain",
      buffer: Buffer.from("x\r\ny"),
    });
    await p.waitForFunction(
      () => document.querySelector("#editor").value === "x\ny",
    );
    await p.click("#find");
    await p.fill("#query", "x");
    await p.fill("#replacement", "z");
    await p.click("#replace");
    const dl = p.waitForEvent("download");
    await p.click("#save");
    assert.equal(fs.readFileSync(await (await dl).path(), "utf8"), "z\r\ny");
    await p.keyboard.press("Control+p");
    await p.fill("#filter", "main");
    await p.keyboard.press("Enter");
    assert.match(await p.inputValue("#editor"), /fn main/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: file, replace, replace all, undo, line, CRLF export, quick open",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
