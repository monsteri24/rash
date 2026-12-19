const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  http = require("http"),
  fs = require("fs"),
  cp = require("child_process");
const origin = "http://127.0.0.1:4912",
  errors = [];
const srv = http
  .createServer((req, res) => {
    const f = req.url === "/" ? "index.html" : req.url.slice(1);
    if (!/^[a-z0-9.]+$/.test(f) || !fs.existsSync("src/" + f)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      "content-type",
      f.endsWith(".html")
        ? "text/html"
        : f.endsWith(".css")
          ? "text/css"
          : "text/javascript",
    );
    res.end(fs.readFileSync("src/" + f));
  })
  .listen(4912, "127.0.0.1");
const testDir = fs.mkdtempSync("/tmp/rash-test-");
fs.writeFileSync(testDir + "/plans.json",JSON.stringify({alpha:"premier",beta:"premier-family",gamma:"pro"}));
const child = cp.spawn(process.execPath, ["companion/server.cjs"], {
  env: {
    ...process.env,
    RASH_WEB_ORIGIN: origin,
    RASH_DATA: testDir,
  },
  stdio: "inherit",
});
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    headless: true, args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"],
  });
  try {
    async function open(name) {
      const p = await browser.newPage({
        viewport: { width: 1280, height: 800 },
      });
      p.setDefaultTimeout(4500);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      await p.addInitScript(()=>{
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){window.heardAudio=true;return start.apply(this,args);};
        const media=navigator.mediaDevices;
        const open=media.getUserMedia.bind(media);
        media.getUserMedia=async opts=>window.mic=await open(opts);
      });
      await p.goto(origin);
      await p.click('[title="Account"]');
      await p.getByLabel("Username").fill(name);
      await p.getByLabel(/Password/).fill("unittest-12345");
      await p.getByText("Create account", { exact: true }).click();
      await p.waitForSelector(".avatar");
      return p;
    }
    const p = await open("alpha"),
      b = await open("beta");
    const free = await open("starter"), pro = await open("gamma");
    for (const [page, feature, level] of [[free,"AI Assistant",1],[free,"Cloud Sync",1],[free,"CrossWork",2],[pro,"CrossWork",2]]) {
      await page.click('[title="'+feature+'"]');
      await page.waitForSelector("#subscriptions[open] .recommended.tier-"+level);
      assert.match(await page.innerText(".subscription-heading p"), new RegExp(feature));
      await page.keyboard.press("Escape");
    }
    await free.click("#settingsToggle");
    await free.click("#completeButton");
    await free.waitForSelector("#subscriptions[open] .recommended.tier-1");
    await free.keyboard.press("Escape");
    await pro.click('[title="AI Assistant"]');
    await pro.waitForSelector("#dockTitle:text-is('AI Assistant')");
    await pro.click("#palette");
    await pro.fill("#searchCommands","CrossWork");
    await pro.press("#searchCommands","Enter");
    await pro.waitForSelector("#subscriptions[open] .recommended.tier-2");
    await pro.keyboard.press("Escape");
    await pro.evaluate(()=>makeDoc("test.rs","pri"));
    await pro.focus("#editor");
    await pro.press("#editor","Control+End");
    await pro.press("#editor","Control+Space");
    await pro.getByRole("button",{name:"println",exact:true}).click();
    assert.equal(await pro.inputValue("#editor"),"println");
    await free.click('[title="Presets"]');
    await free.waitForSelector("#subscriptions[open] .recommended.tier-1");
    await free.keyboard.press("Escape");
    await pro.click('[title="Presets"]');
    await pro.getByText("Create clicker.py").click();
    assert.match(await pro.inputValue("#editor"), /root.mainloop/);
    await pro.evaluate(()=>document.dispatchEvent(new KeyboardEvent("keydown",{key:"ö",ctrlKey:true})));
    assert.ok(await pro.isVisible("#terminalPanel"));
    for (const mode of ["Text chat","Voice chat"]) {
      for (const page of [p,b]) {
        await page.click('[title="Chat"]');
        await page.getByText(mode,{exact:true}).click();
      }
      await p.getByText("Create chat",{exact:true}).click();
      const invite=await p.getByLabel("Private invite code").inputValue();
      await b.getByLabel("Invite code").fill(invite);
      await b.getByText("Join chat",{exact:true}).click();
      if(mode==="Text chat"){
        await p.getByLabel("Message",{exact:true}).fill("Hello world");
        await p.getByText("Send",{exact:true}).click();
        await b.getByText("Hello world").waitFor();
      }else{
        await b.getByText("Voice · connected",{exact:true}).waitFor({timeout:12000});
        await b.waitForFunction(()=>window.heardAudio);
        await p.waitForFunction(()=>window.heardAudio);
        await p.getByText("Mute",{exact:true}).click();
        await p.getByText("Unmute",{exact:true}).waitFor();
      }
      for(const page of [p,b]){
        await page.getByText(mode==="Text chat"?"Leave chat":"End call",{exact:true}).click();
        await page.click('[title="Account"]');
        if(mode==="Voice chat")assert.equal(await page.evaluate(()=>window.mic.getTracks()[0].readyState),"ended");
      }
    }
    await p.click("#welcomeNew");
    await p.selectOption("#fileLang", "Thor");
    await p.click("#accept");
    await p.fill("#editor", '>thor;\nx name = "Rash"\nWrite:(Hello /name/)');
    await p.click("#run");
    assert.match(await p.innerText("#terminalOutput"), /Hello Rash/);
    await p.click("#hidePanel");
    await p.click('[title="Cloud Sync"]');
    await p.getByText(/Upload open/).click();
    await p.click("#accept");
    await p.getByText("Snapshot saved.").waitFor();
    await p.click('[title="CrossWork"]');
    await p.getByText("Share current file").click();
    const code = await p.getByLabel("Private invite code").inputValue();
    await b.click('[title="CrossWork"]');
    await b.getByLabel("Invite code").fill(code);
    await b.getByText("Join in a new tab").click();
    await b.waitForFunction(() => editor.value.includes("Hello"));
    await b.fill("#editor", "Write:(Changed)");
    await p.waitForFunction(() => editor.value.includes("Changed"));
    await p.click('[title="Time Machine"]');
    await p.screenshot({ path: "/tmp/editor2.png" });
    await p.click('[title="Plans"]');
    await p.screenshot({ path: "/tmp/plans2.png" });
    await p.keyboard.press("Escape");
    await p.click('[title="Settings"]');
    await p
      .selectOption("#themeChoice", "Ocean")
      .catch(() => {});
    await p.click("#doneSettings");
    await p.keyboard.press("F11");
    await p.keyboard.press("Escape");
    await p.bringToFront();
    await p.click("#palette");
    await p.fill("#searchCommands", "split");
    await p.keyboard.press("Enter");
    await p.click(".secondary");
    await p.fill(".secondary", "Write:(Split)");
    assert.equal(await p.inputValue("#editor"), "Write:(Split)");
    assert.deepEqual(errors, []);
    console.log(
      "PASS Thor, accounts, upload, two-client CrossWork, sidebar, split, commands",
    );
  } finally {
    await browser.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    srv.close();
    child.kill();
  });
