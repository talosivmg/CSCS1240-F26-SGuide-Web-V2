// Run against the local or public site with Playwright and Chrome available.
// Example: node tools/check_live_sync.cjs http://127.0.0.1:8000
// Result path is optional. Never mocks the player, the network or the PDF reader.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const url = (process.argv[2] || "").replace(/\/$/, "");
if (!url) throw new Error("Pass the URL serving the docs directory.");
const report = {
  site: url,
  checks: [],
  errors: [],
  checkedUTC: new Date().toISOString(),
};
const output = process.argv[3];
async function wait(test, arg, page, timeout = 23000) {
  await page.waitForFunction(test, arg, { timeout });
}
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--autoplay-policy=no-user-gesture-required",
      "--disable-accelerated-video-decode",
    ],
  });
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.on("pageerror", (e) => report.errors.push(String(e)));
    async function open(guide, format, cue) {
      const h = "#workspace?" + new URLSearchParams({ guide, format, cue });
      await page.goto(url + "/" + h);
      await page.waitForSelector(
        format === "pdf" ? ".pdf-paper canvas" : "#reader [data-anchor]",
      );
    }
    async function assertProvider(id) {
      await wait(
        (id) => {
          const frame = document.querySelector(".video-stage iframe");
          return (
            frame && window.YT?.get(frame.id)?.getVideoData?.()?.video_id === id
          );
        },
        id,
        page,
      );
    }
    async function sustained(video, at) {
      const attempts = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        const state = await page
          .waitForFunction(
            ({ video, start }) => {
              const frame = document.querySelector(".video-stage iframe");
              const player = frame && window.YT?.get?.(frame.id);
              const time = player?.getCurrentTime?.();
              if (
                player?.getVideoData?.()?.video_id === video &&
                player?.getPlayerState?.() === 1 &&
                time > start + 0.35 &&
                time < start + 40
              )
                return { time };
              const retry = document.querySelector(".player-status button");
              if (retry)
                return {
                  error: document.querySelector(".player-status").textContent,
                };
              return false;
            },
            { video, start: at },
            { timeout: 24000 },
          )
          .then(
            (h) => h.jsonValue(),
            () => ({ error: "Waiting for sustained playback timed out" }),
          );
        attempts.push(state);
        if (state.time) {
          report.checks.push({
            name: "Sustained provider playback",
            video,
            at,
            attempts,
          });
          return;
        }
        if (
          attempt < 2 &&
          (await page.getByRole("button", { name: "Retry embed" }).count())
        ) {
          await page.getByRole("button", { name: "Retry embed" }).click();
        } else break;
      }
      report.checks.push({
        name: "Observed provider playback interruption",
        video,
        at,
        attempts,
      });
      throw new Error(
        "Sustained real playback unavailable for " + video + " at " + at,
      );
    }
    async function manualSeek(time) {
      await page.evaluate((t) => {
        const p = window.YT.get(
          document.querySelector(".video-stage iframe").id,
        );
        p.seekTo(t, true);
        p.playVideo();
      }, time);
      await wait(
        (t) => {
          const p = window.YT.get(
            document.querySelector(".video-stage iframe").id,
          );
          return (
            p.getPlayerState() === 1 &&
            p.getCurrentTime() > t + 0.15 &&
            p.getCurrentTime() < t + 12
          );
        },
        time,
        page,
      );
    }
    async function current() {
      return page.evaluate(() =>
        window.YT.get(
          document.querySelector(".video-stage iframe").id,
        ).getCurrentTime(),
      );
    }
    const network = new Set();
    const media = await page.context().newCDPSession(page);
    await media.send("Media.enable");
    const mediaErrors = [];
    media.on("Media.playerErrorsRaised", (ev) => {
      for (const e of ev.errors)
        mediaErrors.push({
          type: e.errorType,
          code: e.code,
          message: e.message,
        });
    });
    page.on("close", () => {
      report.mediaErrors = mediaErrors;
    });
    page.on("requestfailed", (req) => {
      const u = new URL(req.url());
      if (u.hostname.endsWith("googlevideo.com"))
        network.add(u.hostname + ": " + req.failure()?.errorText);
    });
    page.on("response", (res) => {
      const u = new URL(res.url());
      if (u.hostname.endsWith("googlevideo.com") && res.status() >= 400)
        network.add(u.hostname + ": HTTP " + res.status());
    });
    page.on("close", () => {
      report.mediaNetworkDiagnostics = [...network];
    });
    async function searchCase() {
      await page.goto(url + "/#search");
      await page.locator("#query").fill("operator overloading");
      await page.locator("#filter-session").selectOption("25");
      const searchLink = page
        .locator(
          '.results a[href*="s25-comprehensive"][href*="cue=a-33"][href*="play=1"]',
        )
        .first();
      await searchLink.waitFor();
      const searchLabel = await searchLink.innerText();
      await searchLink.click();
      await page.waitForSelector("#a-33.current-cue");
      assert.equal(
        await page.locator(".original-video").getAttribute("href"),
        "https://youtu.be/eU49LGG63rM?t=3106",
      );
      await sustained("eU49LGG63rM", 3106);
      const resultTime = await current();
      await page
        .getByRole("link", { name: "Return to search results" })
        .click();
      await page.waitForSelector("#query");
      assert.equal(
        await page.locator("#query").inputValue(),
        "operator overloading",
      );
      assert.equal(await page.locator("#filter-session").inputValue(), "25");
      report.checks.push({
        name: "Search to synchronized S25 passage and real playback",
        query: "operator overloading",
        searchLabel,
        resultTime,
        returnedToSearch: true,
      });
    }
    async function session25() {
      const scroller = page.locator("#reader-scroll");
      await open("s25-comprehensive", "md", "a-33");
      await page.getByRole("button", { name: "Load lecture player" }).click();
      await sustained("eU49LGG63rM", 0);
      report.checks.push({
        name: "Initial genuine playback",
        time: await current(),
      });
      await page.locator('[data-anchor="a-33"]').click();
      await sustained("eU49LGG63rM", 3106);
      await page.waitForSelector("#a-33.current-cue");
      await wait(
        () =>
          !document
            .querySelector(".sync-state")
            .textContent.includes("Requested"),
        null,
        page,
      );
      report.checks.push({
        name: "Session 25 Markdown passage to real YouTube seek",
        sourceRange: "51:46–53:23",
        time: await current(),
        state: await page.locator(".sync-state").innerText(),
      });
      await manualSeek(2295);
      await page.waitForSelector("#a-19.current-cue");
      const delta = await page.evaluate(() =>
        Math.abs(
          document.querySelector("#a-19").getBoundingClientRect().top -
            document.querySelector("#reader-scroll").getBoundingClientRect()
              .top,
        ),
      );
      assert(delta < 75);
      report.checks.push({
        name: "YouTube seek to Markdown auto-follow",
        time: await current(),
        selected: "a-19",
        passageOffset: delta,
      });
      await page.locator("#follow").selectOption("highlight");
      await scroller.evaluate((n) => (n.scrollTop = 120));
      const before = await scroller.evaluate((n) => n.scrollTop);
      await manualSeek(65);
      await page.waitForSelector("#a-1.current-cue");
      const after = await scroller.evaluate((n) => n.scrollTop);
      assert(Math.abs(after - before) < 2);
      report.checks.push({
        name: "Highlight only",
        selected: "a-1",
        before,
        after,
      });
      await page.locator("#follow").selectOption("independent");
      await manualSeek(2295);
      assert.equal(await page.locator("#reader .current-cue").count(), 0);
      // Return immediately after the provider accepts a manual seek, before the next UI poll.
      await page.locator("#sync-return").click();
      await page.waitForSelector("#a-19.current-cue");
      report.checks.push({
        name: "Independent reading and explicit return",
        selectedAfterReturn: "a-19",
      });
      await page.locator("#follow").selectOption("auto");
      await page.locator("#sync-pause").click();
      await manualSeek(65);
      await wait(
        () => JSON.parse(localStorage.getItem("pls2.video.eU49LGG63rM")) < 90,
        null,
        page,
      );
      assert.equal(
        await page.locator(".sync-state").innerText(),
        "Synchronization paused.",
      );
      await page.locator("#sync-pause").click();
      await page.waitForSelector("#a-1.current-cue");
      report.checks.push({
        name: "Pause and resume synchronization",
        selectedAfterResume: "a-1",
      });
      await page.locator('[data-format="pdf"]').click();
      await page.waitForSelector(".pdf-paper canvas");
      await manualSeek(3107);
      await wait(
        () =>
          document.querySelector('input[aria-label="PDF page"]').value === "15",
        null,
        page,
      );
      await page.waitForSelector(
        '.pdf-paper canvas[aria-label="Original PDF, page 15"]',
      );
      await page.waitForSelector('.pdf-cues [data-cue="a-33"].current-cue');
      await page.locator('.pdf-cues [data-cue="a-33"]').click();
      const fallback = await page
        .locator(".original-video")
        .getAttribute("href");
      assert.equal(fallback, "https://youtu.be/eU49LGG63rM?t=3106");
      report.checks.push({
        name: "Session 25 PDF reverse follow, canvas and page-control seek",
        page: 15,
        cue: "a-33",
        fallback,
      });
      // Interrupt a document seek before the next polling interval.
      await manualSeek(2295);
      await wait(
        () =>
          document.querySelector('input[aria-label="PDF page"]').value === "11",
        null,
        page,
      );
      report.checks.push({
        name: "Manual seek immediately supersedes PDF cue",
        page: 11,
        seconds: await current(),
      });
      await page.evaluate(() =>
        window.YT.get(
          document.querySelector(".video-stage iframe").id,
        ).pauseVideo(),
      );
      await wait(
        () =>
          window.YT.get(
            document.querySelector(".video-stage iframe").id,
          ).getPlayerState() === 2,
        null,
        page,
      );
      await page.evaluate(() =>
        window.YT.get(document.querySelector(".video-stage iframe").id).seekTo(
          3107,
          true,
        ),
      );
      await wait(
        () =>
          document.querySelector('input[aria-label="PDF page"]').value === "15",
        null,
        page,
      );
      report.checks.push({
        name: "Seek while video paused",
        page: 15,
        seconds: await current(),
      });
    }
    async function session14() {
      await open("s14-comprehensive", "md", "a-11");
      await page.getByRole("button", { name: "Load lecture player" }).click();
      await sustained("QzEXMGvlFf4", 0);
      await page.locator('[data-anchor="a-11"]').click();
      await sustained("QzEXMGvlFf4", 120);
      await page.waitForSelector("#a-11.current-cue");
      await wait(
        () =>
          !document
            .querySelector(".sync-state")
            .textContent.includes("Requested"),
        null,
        page,
      );
      await manualSeek(545);
      await page.waitForSelector("#a-12.current-cue");
      report.checks.push({
        name: "Switch to Session 14, real reverse follow",
        provider: "QzEXMGvlFf4",
        selected: "a-12",
      });
    }
    async function supplemental() {
      await open("s13-supplemental", "pdf", "a-2");
      await page.getByRole("button", { name: "Load lecture player" }).click();
      await sustained("ysBjBxdMvwU", 0);
      const source = page.locator('.pdf-cues [data-cue="a-2"]');
      await source.click();
      await assertProvider("ysBjBxdMvwU");
      const title = await page.locator("h1").innerText();
      assert.equal(
        await page.locator('input[aria-label="PDF page"]').inputValue(),
        "10",
      );
      await sustained("ysBjBxdMvwU", 2895);
      await wait(
        () =>
          document
            .querySelector(".sync-state")
            .textContent.includes("No corresponding passage"),
        null,
        page,
      );
      report.checks.push({
        name: "Corrected Session 13 supplemental recording and verified PDF page",
        title,
        provider: "ysBjBxdMvwU",
        cue: "48:15",
        page: 10,
        unmappedAfterPoint: true,
      });
    }
    const cases = { session25, session14, supplemental, search: searchCase };
    const wanted = process.argv[4];
    if (wanted && !Object.hasOwn(cases, wanted))
      throw new Error("Unknown case: " + wanted);
    for (const [name, run] of Object.entries(cases)) {
      if (!wanted || wanted === name) await run();
    }
    assert.deepEqual(report.errors, []);
    report.result = "passed";
  } catch (e) {
    report.result = "failed";
    report.failure = e.message;
    process.exitCode = 1;
    if (page)
      report.diagnostic = await page
        .evaluate(() => {
          const id = document.querySelector(".video-stage iframe")?.id;
          const p = id && window.YT?.get?.(id);
          return {
            url: location.href,
            state: document.querySelector(".sync-state")?.textContent,
            player: document.querySelector(".player-status")?.textContent,
            providerState: p?.getPlayerState?.(),
            seconds: p?.getCurrentTime?.(),
            selected: document.querySelector(".current-cue")?.id,
            currentPage: document.querySelector(".pdf-tools input")?.value,
            view: document.querySelector("#follow")?.value,
          };
        })
        .catch(() => null);
  } finally {
    await browser.close();
    const body = JSON.stringify(report, null, 2) + "\n";
    if (output) fs.writeFileSync(output, body);
    console.log(body);
  }
})();
