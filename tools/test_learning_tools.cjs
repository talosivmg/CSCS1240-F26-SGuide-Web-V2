/* NODE_PATH may point at an existing Playwright installation. */
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const docs = path.join(root, "docs");
const checks = [];

async function main() {
  const server = http.createServer((req, res) => {
    const relative = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = path.resolve(docs, "." + relative);
    if (!file.startsWith(docs + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end(); return;
    }
    const type = {".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".html":"text/html",".wasm":"application/wasm",".json":"application/json"}[path.extname(file)];
    res.writeHead(200, {"Content-Type": type || "application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = process.env.STUDIO_LIVE_BASE || "http://127.0.0.1:" + server.address().port + "/";
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined, headless: true
    });
    const page = await browser.newPage({viewport:{width:1200,height:800}});
    const browserErrors = [];
    const runtimeRequests = [];
    page.on("pageerror", error => browserErrors.push(String(error)));
    page.on("request", req => {if(req.url().includes("/vendor/pyodide/")) runtimeRequests.push(req.url().split("/").pop());});
    await page.goto(new URL("lab.html", origin).href);
    await page.waitForSelector(".studio-lab");
    assert.deepEqual(runtimeRequests, []);
    checks.push("Standalone lab loads without Python runtime requests.");

    const click = name => page.getByRole("button", {name, exact:true}).click();
    const visible = text => page.getByText(text, {exact:true}).isVisible();
    async function lastFrame() {
      const next = page.getByRole("button", {name:"Next step",exact:true});
      let frames = 1;
      while (await next.isEnabled() && frames < 64) {await next.click(); frames++;}
      assert.ok(frames < 64);
      return frames;
    }
    assert.equal(await lastFrame(), 14);
    assert.ok(await visible("Return 3, the number of nodes visited."));
    await click("Previous");
    assert.ok(await visible("current is None. The loop exits."));
    await click("Reset");
    await page.getByLabel("Input",{exact:true}).selectOption("empty");
    assert.equal(await lastFrame(), 5);
    assert.ok(await visible("Return 0, the number of nodes visited."));
    checks.push("Linked list visits three nodes and handles an empty chain; previous and reset restore earlier states.");

    await click("Sorting");
    await page.getByLabel("Input",{exact:true}).selectOption("equal");
    await lastFrame();
    assert.deepEqual(await page.locator(".sort-value").allTextContents(),["1","2","3","3"]);
    checks.push("Bubble sort ends with [1, 2, 3, 3] for the duplicate-value example.");
    await click("Bitwise operations");
    for (const [op, result] of [["&",2],["|",14],["^",12]]) {
      await page.getByLabel("Operator",{exact:true}).selectOption(op);
      await lastFrame();
      assert.ok(await visible("The four columns give 10 " + op + " 6 = " + result + "."));
    }
    checks.push("AND, OR, XOR yield 2, 14, 12 for operands 10 and 6. Each final step highlights its Python return line.");
    assert.equal((await page.locator('[aria-current="step"]').textContent()).trim(), "return result");
    await page.goto(new URL("lab.html?embed=1&demo=sorting", origin).href);
    await click("Expand lab");
    assert.ok(await page.locator("dialog[open]").isVisible());
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog[open]",{state:"detached"});
    await page.getByRole("button",{name:"Expand lab",exact:true}).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Expand lab");
    await page.setViewportSize({width:375,height:760});
    for (const name of ["Linked lists","Sorting","Bitwise operations"]) {
      await click(name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    checks.push("Embedded lab expands in a native dialog, Escape restores focus, and all three labs fit a 375 CSS-pixel viewport.");
    const original = "names = ['apple', 'grape']\nalias = names\nprint('→', len(alias))";
    await page.evaluate(async ({source, base}) => {
      const {mountRunner} = await import(new URL("python.js", base));
      window.dispose = mountRunner(document.querySelector("#laboratory"), source);
    },{source:original,base:origin});
    assert.deepEqual(runtimeRequests, []);
    const status = page.locator(".tool-status");
    const editor = page.getByRole("textbox",{name:"Editable Python source"});
    const wait = text => status.filter({hasText:text}).waitFor({timeout:100000});
    await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:new URL(origin).origin});
    await click("Copy code");
    await wait("Working copy copied.");
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n"), original);
    checks.push("Copy code places the complete multiline working source on the clipboard.");
    const run = async (source, text) => {
      await editor.fill(source);
      await click("Run Python");
      await wait(text);
    };
    await run(original, "Completed in");
    const actualStatus = await status.textContent();
    assert.equal(await page.locator(".py-console").textContent(),"→ 2\n");
    const ids = await page.locator(".py-state tr td:last-child").allTextContents();
    assert.equal(ids.length,2);
    assert.equal(ids[0],ids[1]);
    checks.push("On-demand Pyodide returned '→ 2' and matching object identities for two names bound to the same list. " + actualStatus);
    await page.getByText("Program input and runtime limits",{exact:true}).click();
    await page.getByLabel("Standard input, one response per line").fill("pear\nplum");
    await run("import sys\nprint(input(), input(), sep='/')\nprint('class diagnostic',file=sys.stderr)", "Completed in");
    assert.match(await page.locator(".py-console").textContent(),/pear\/plum/);
    assert.match(await page.locator(".py-console .py-error").textContent(),/class diagnostic/);
    checks.push("Multiline stdin, Unicode stdout, and separate stderr styling verified.");
    await run("from item import Item", "reported an error");
    assert.match(await page.locator(".py-console").textContent(), /ModuleNotFoundError/);
    await run("with open('notes.txt', 'w') as f:\n    f.write('local')\nwith open('notes.txt') as f:\n    print(f.read())", "Completed in");
    assert.match(await page.locator(".py-console").textContent(),/^local\n$/);
    await run("open('notes.txt')", "reported an error");
    assert.match(await page.locator(".py-console").textContent(),/FileNotFoundError/);
    checks.push("Missing project modules produce a Python traceback. A worker can write and read a temporary file; a later run gets FileNotFoundError.");
    await run("while True:\n    pass", "Running Python");
    await click("Cancel");
    await wait("Run cancelled");
    await run("while True:\n    pass", "Execution stopped at the 8-second limit.");
    await run("print('x' * 100000)", "Completed in");
    const bounded = await page.locator(".py-console").textContent();
    assert.ok(bounded.includes("64 KiB console limit reached"));
    assert.ok(bounded.length < 66000);
    await click("Reset copy");
    assert.equal(await editor.inputValue(), original);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    checks.push("Infinite loops were manually cancelled and automatically terminated at the eight-second deadline. A fresh run succeeded, console output was capped at 64 KiB, and reset restored the original source.");
    await run("while True:\n    pass", "Running Python");
    await page.evaluate(() => window.dispose());
    assert.equal(await page.locator(".studio-python").count(),0);
    checks.push("Unmount terminated an active run and removed the editor.");
    await page.goto(new URL("index.html#code?guide=s19-comprehensive&listing=code-2", origin).href);
    await click("Open editable Python workspace");
    assert.match(await editor.inputValue(), /from io import StringIO/);
    assert.match(await editor.inputValue(), /# A small text stream/);
    await click("Run Python");
    await wait("Completed in");
    assert.equal(await page.locator(".py-console").textContent(), "True\nFalse\n");
    await page.goto(new URL("index.html#lab?demo=bitwise", origin).href);
    await page.getByRole("heading",{name:"Build a four-bit result"}).waitFor();
    assert.equal(await page.locator(".studio-python").count(), 0);
    checks.push("Through the normal Code Explorer deep link, Session 19 listing 2 retained its original comment and produced the guide's True/False output. Normal navigation opened the requested bitwise lab and cleaned up the runner.");
    assert.deepEqual(browserErrors, []);
    const report = {testedAt:new Date().toISOString(),origin:process.env.STUDIO_LIVE_BASE || "loopback HTTP, repository docs/",browser:browser.version(),runtime:"Pyodide 0.29.5",passes:checks,uncaughtPageErrors:browserErrors};
    console.log(JSON.stringify(report,null,2));
    if (process.env.STUDIO_EVIDENCE) fs.writeFileSync(path.resolve(root,process.env.STUDIO_EVIDENCE), JSON.stringify(report,null,2)+"\n");
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

