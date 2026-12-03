// Run with Playwright installed; pass a site URL and an output JSON path.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const base = (process.argv[2] || "http://127.0.0.1:8214/").replace(/\/?$/, "/"),
  output = process.argv[3];
const evidence = {
  base,
  utc: new Date().toISOString(),
  checks: [],
  browserExceptions: [],
  httpErrors: [],
  accessibility: [],
  sizes: [],
};
const record = (name, result) => evidence.checks.push({ name, result });
(async () => {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => evidence.browserExceptions.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(base) && r.status() >= 400)
      evidence.httpErrors.push([r.status(), r.url()]);
  });
  const goto = async (hash) => {
    await page.goto(base + hash);
  };
  const read = async (selector) => page.locator(selector).first().innerText();
  const axe = process.env.AXE_JS;
  async function audit(route) {
    if (!axe) return;
    await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () => {
      const a = await axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      });
      return a.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes
          .map((n) => ({ target: n.target, summary: n.failureSummary }))
          .slice(0, 4),
      }));
    });
    evidence.accessibility.push({ route, violations });
  }
  try {
    await goto("#home");
    await page.waitForSelector(".traceboard");
    await page.evaluate(() => document.fonts.ready);
    const resources = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map((e) => ({
          url: e.name,
          bytes: e.encodedBodySize,
          ms: Math.round(e.duration),
        })),
    );
    assert(
      !resources.some((e) =>
        /pyodide|pdf\.min\.mjs|youtube.com|data\/search/.test(e.url),
      ),
    );
    record("Initial resource cost and lazy loading", {
      resources: resources.length,
      bytes: resources.reduce((s, e) => s + e.bytes, 0),
      domMs: await page.evaluate(() =>
        Math.round(
          performance.getEntriesByType("navigation")[0]
            .domContentLoadedEventEnd,
        ),
      ),
    });
    await page.locator("#sample-step").click();
    assert.equal(await read("#sample-state"), 'item = "B"');
    await audit("home");
    if (process.env.STUDIO_SHOTS) {
      fs.mkdirSync(process.env.STUDIO_SHOTS, { recursive: true });
      await page.screenshot({
        path: path.join(process.env.STUDIO_SHOTS, "overview.png"),
      });
    }
    await page.keyboard.press("Control+k");
    await page.locator("#query").fill("operator overloading");
    await page.locator(".result").filter({ hasText: "51:46" }).waitFor();
    assert.equal(await page.locator(".result").count(), 4);
    assert((await page.locator(".result mark").count()) > 0);
    const matched = page
      .locator(".result")
      .filter({ hasText: "51:46" })
      .first();
    const cueHref = await matched
      .getByRole("link", { name: /Seek 51:46/ })
      .getAttribute("href");
    assert(cueHref.includes("s25-comprehensive") && cueHref.includes("play=1"));
    await matched.getByRole("link", { name: "PDF p. 15" }).click();
    await page.locator(".pdf-paper canvas").waitFor();
    assert.equal(
      await page.getByLabel("PDF page", { exact: true }).inputValue(),
      "15",
    );
    record("Search to passage and PDF", {
      literalMatches: 4,
      seekAction: cueHref,
      page: 15,
      canvasPixels: await page
        .locator("canvas")
        .evaluate((e) => [e.width, e.height]),
    });
    await page.getByRole("link", { name: "Return to search results" }).click();
    await page.waitForSelector(".result");
    assert.equal(
      await page.locator("#query").inputValue(),
      "operator overloading",
    );
    await page.locator("#query").fill("fruit[2]");
    await page.waitForFunction(
      () =>
        document.querySelector(".result mark")?.textContent.toLowerCase() ===
        "fruit[2]",
    );
    record("Exact bracket syntax", await read(".listcount"));
    for (const term of ["__iter__", "==", "operator overloading"]) {
      await page.locator("#query").fill(term);
      await page.waitForFunction(t => [...document.querySelectorAll(".result mark")].some(m => m.textContent.toLowerCase() === t), term);
      assert(await page.locator(".result").count() > 0);
    }
    await page.locator("#query").fill("base two");
    await page.locator("#related").check();
    await page.waitForSelector(".result .meta");
    await page.waitForFunction(()=>[...document.querySelectorAll(".meta")].some(n=>n.textContent.includes("Related concept")));
    record("Related concepts and exact syntax", "Glossary expansions labeled separately; __iter__, == and fruit[2] returned literal source markup.");
    await page.locator("#related").uncheck();
    await page.locator("#query").fill("fruit[2]");
    await page.locator("#filter-session").selectOption("25");
    await page.locator("#filter-edition").selectOption("comprehensive");
    await page.waitForTimeout(250);
    assert(
      (await page.locator(".result .meta").allTextContents()).every((t) =>
        t.includes("Session 25 · comprehensive"),
      ),
    );
    await page.locator("#query").fill("zzzz_nonexistent_!");
    await page
      .getByText("No sections match these terms and filters.")
      .waitFor();
    await audit("search");
    await goto("#lectures");
    await page.waitForSelector(".lecture-row");
    assert.equal(await page.locator(".lecture-row").count(), 36);
    await page.locator("#lecture-query").fill("bonus");
    assert.equal(await page.locator(".lecture-row").count(), 1);
    await page.locator("#lecture-query").fill("clEdDvUobVc");
    assert(
      await page
        .getByText("Course identity conflict", { exact: false })
        .count(),
    );
    await page.getByRole("link", { name: "Open lecture" }).click();
    await page.locator(".video-stage").waitFor();
    assert.equal(await page.locator(".reader-panel").count(), 0);
    assert(
      (await page.locator(".original-video").getAttribute("href")).includes(
        "clEdDvUobVc",
      ),
    );
    await goto("#workspace?guide=s25-comprehensive&format=md");
    await page.waitForSelector("#a-33");
    assert(
      (await page.locator("#a-33").getAttribute("href")).endsWith(
        "eU49LGG63rM?t=3106",
      ),
    );
    await page.locator(".section-jump select").selectOption("sec-15");
    const y = await page
      .locator("#reader-scroll")
      .evaluate((el) => el.scrollTop);
    assert(y > 100);
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: "Expand reader" }).click();
    assert.equal(await page.locator(".video-panel").isVisible(), false);
    await page.getByRole("button", { name: "Restore reader" }).click();
    await audit("workspace");
    await goto("#code?guide=s25-comprehensive&listing=code-1");
    await page.waitForSelector(".source-code");
    assert((await page.locator(".source-code .line").count()) > 3);
    assert(await page.locator(".tok-comment").count());
    await page.getByText("Guide explanation, outputs & tables").click();
    assert(await page.locator(".details-body table").count());
    await page
      .getByRole("button", { name: "Open editable Python workspace" })
      .click();
    await page.locator(".runner-host textarea").first().waitFor();
    await audit("code");
    await goto("#workspace");
    await page.waitForSelector("#reader .guide-section");
    const restored = await page
      .locator("#reader-scroll")
      .evaluate((el) => el.scrollTop);
    assert(Math.abs(restored - y) < 4);
    record("Session and reader restoration", {
      session: 25,
      scrollBefore: y,
      scrollAfter: restored,
    });
    await goto("#lectures");
    await page.locator("#lecture-query").fill("");
    await audit("lectures");
    for (const width of [1440, 1024, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 840 });
      for (const [route, selector] of [
        ["home", ".hero"],
        ["workspace?guide=s25-comprehensive&format=md", ".guide-section"],
        ["search", ".results"],
        ["lectures", ".lecture-list"],
        ["code", ".code-detail pre"],
        ["lab", ".studio-lab"],
        ["story", "dialog"],
      ]) {
        await goto("#" + route);
        await page.locator(selector).first().waitFor({ state: "attached" });
        await page.evaluate(() => document.fonts.ready);
        const actual = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        evidence.sizes.push({ width, route, actual });
        assert(
          actual <= width + 1,
          "Overflow " + route + " at " + width + " width: " + actual,
        );
        if (width === 375 && route === "home" && process.env.STUDIO_SHOTS)
          await page.screenshot({
            path: path.join(process.env.STUDIO_SHOTS, "mobile.png"),
            fullPage: true,
          });
      }
    }
    await goto("#home");
    await page.locator("#collapse").click();
    assert(await page.locator("#rail").isVisible());
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#rail").isVisible(), false);
    await page.setViewportSize({ width: 1280, height: 900 });
    await goto("#lab");
    await page.locator(".studio-lab").waitFor();
    await audit("lab");
    await goto("#story");
    await page.locator("dialog").waitFor({ state: "attached" });
    await audit("story");
    const fractional=await page.evaluate(async()=>{
      const {matchAt}=await import("./workspace.js");
      const response=await fetch("data/guides/s32-comprehensive.json");
      const anchors=(await response.json()).sections.flatMap(s=>s.anchors);
      const point=anchors.find(a=>a.start===178.65&&a.end===null);
      const range=anchors.find(a=>a.start===178.65&&a.end===180.65);
      return {point:matchAt([point],178.7)?.id===point.id,range:matchAt([range],180.6)?.id===range.id,
        before:matchAt([range],178.6)===null,after:matchAt([range],180.7)===null};
    });
    assert(Object.values(fractional).every(Boolean));
    record("Fractional cue boundaries from Session 32", fractional);
    assert.deepEqual(evidence.browserExceptions, []);
    assert.deepEqual(evidence.httpErrors, []);
    record(
      "Keyboard and mobile navigation",
      "Ctrl+K opens search, Escape closes navigation. All seven routes fit the five tested widths.",
    );
    assert(
      !evidence.accessibility.some((a) => a.violations.length),
      "Accessibility findings require review",
    );
    evidence.result = "passed";
  } catch (e) {
    evidence.result = "failed";
    evidence.failure = e.message;
    process.exitCode = 1;
  } finally {
    await browser.close();
    if (output)
      fs.writeFileSync(output, JSON.stringify(evidence, null, 2) + "\n");
    console.log(
      evidence.result,
      evidence.failure || "",
      evidence.checks.map((c) => c.name),
      evidence.accessibility.filter((a) => a.violations.length),
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
