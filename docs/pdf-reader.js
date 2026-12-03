import { esc, icon } from "./common.js";
export async function pdfReader(host, guide, anchors, initial, onPage, seek) {
  const lib = await import("./vendor/pdfjs/pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL(
    "./vendor/pdfjs/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const base = new URL("./vendor/pdfjs/", import.meta.url).href;
  const task = lib.getDocument({
    url: guide.pdf,
    standardFontDataUrl: base + "standard_fonts/",
    wasmUrl: base + "wasm/",
    iccUrl: base + "iccs/",
    isEvalSupported: false,
  });
  let doc,
    disposed = false,
    page = initial || 1,
    sequence = 0,
    rendering,
    timer,
    active = null;
  host.innerHTML = `<div class="pdf-tools"><button type="button" data-prev aria-label="Previous PDF page">${icon("chevron-left", 15)}</button><label>Page <input type="number" min="1" max="${guide.pages}" aria-label="PDF page" value="${page}"> / ${guide.pages}</label><button type="button" data-next aria-label="Next PDF page">${icon("chevron-right", 15)}</button><a href="${esc(guide.pdf)}" target="_blank" rel="noopener">Original PDF</a></div><div class="pdf-cues" aria-label="Timestamps on this PDF page"></div><div class="pdf-paper" aria-busy="true"></div><details><summary>Page text</summary><p class="pdf-text"></p></details>`;
  const field = host.querySelector("input"),
    paper = host.querySelector(".pdf-paper"),
    chips = host.querySelector(".pdf-cues");
  function paintCues() {
    host.querySelectorAll("[data-cue]").forEach((el) => {
      el.classList.toggle("current-cue", el.dataset.cue === active);
      if (el.dataset.cue === active) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
  }
  function renderChips(items) {
    chips.innerHTML = items.length
      ? "<strong>Seek from page " +
        page +
        "</strong><div>" +
        items
          .map(
            (a) =>
              `<a href="https://youtu.be/${esc(guide.video)}?t=${a.start}" data-cue="${a.id}" title="${esc(a.context)}">${esc(a.label)}</a>`,
          )
          .join("") +
        "</div>"
      : "No verified lecture timestamp on page " + page + ".";
    paintCues();
  }
  host.addEventListener("click", (e) => {
    const a = e.target.closest("[data-cue]");
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      seek(anchors.find((c) => c.id === a.dataset.cue));
    }
  });
  async function show(number, force = false) {
    if (disposed) return;
    const next = Math.min(
      guide.pages,
      Math.max(1, Math.round(Number(number) || 1)),
    );
    if (!force && page === next && paper.querySelector("canvas")) return;
    const token = ++sequence;
    page = next;
    onPage(page);
    field.value = String(page);
    host.querySelector("[data-prev]").disabled = page === 1;
    host.querySelector("[data-next]").disabled = page === guide.pages;
    const pts = anchors.filter((a) => a.page === page);
    renderChips(pts);
    rendering?.cancel();
    paper.setAttribute("aria-busy", "true");
    try {
      doc = await task.promise;
      if (disposed || token !== sequence) return;
      const item = await doc.getPage(next);
      if (disposed || token !== sequence) return;
      const native = item.getViewport({ scale: 1 }),
        width = Math.max(180, Math.floor(paper.clientWidth || 550));
      const scale = width / native.width,
        viewport = item.getViewport({ scale }),
        density = Math.min(2, window.devicePixelRatio || 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width * density);
      canvas.height = Math.ceil(viewport.height * density);
      canvas.style.width = "100%";
      canvas.setAttribute("aria-label", "Original PDF, page " + next);
      const job = item.render({
        canvas,
        viewport,
        transform: [density, 0, 0, density, 0, 0],
      });
      rendering = job;
      await job.promise;
      const content = await item.getTextContent();
      if (disposed || token !== sequence) return;
      paper.replaceChildren(canvas);
      host.querySelector(".pdf-text").textContent = content.items
        .map((x) => x.str + (x.hasEOL ? "\n" : " "))
        .join("");
      // Use a text overlay only for a whole PDF text run that uniquely agrees with one page cue.
      const normal = (s) =>
        s
          .replace(/[−–—]/g, "-")
          .replace(/\s/g, "")
          .replace(/^[([]|[.,;)\]]+$/g, "");
      for (const a of pts) {
        const match = content.items.filter(
          (x) => x.str && normal(x.str) === normal(a.label),
        );
        if (
          match.length !== 1 ||
          pts.filter((x) => normal(x.label) === normal(a.label)).length !== 1
        )
          continue;
        const t = match[0],
          coord = lib.Util.transform(viewport.transform, t.transform),
          height = Math.hypot(coord[2], coord[3]);
        if (height <= 0 || t.width <= 0) continue;
        const link = document.createElement("a");
        link.href = "https://youtu.be/" + guide.video + "?t=" + a.start;
        link.dataset.cue = a.id;
        link.className = "pdf-overlay";
        link.title = "Seek to " + a.label;
        link.setAttribute("aria-label", link.title);
        Object.assign(link.style, {
          left: (coord[4] / viewport.width) * 100 + "%",
          top: ((coord[5] - height) / viewport.height) * 100 + "%",
          width: ((t.width * scale) / viewport.width) * 100 + "%",
          height: (height / viewport.height) * 100 + "%",
        });
        paper.append(link);
      }
      paintCues();
      paper.setAttribute("aria-busy", "false");
    } catch (e) {
      if (
        !disposed &&
        token === sequence &&
        e.name !== "RenderingCancelledException"
      ) {
        paper.textContent =
          "PDF page unavailable. Open the original PDF above. " + e.message;
        paper.setAttribute("aria-busy", "false");
      }
    }
  }
  field.onchange = () => show(field.value);
  host.querySelector("[data-prev]").onclick = () => show(page - 1);
  host.querySelector("[data-next]").onclick = () => show(page + 1);
  await show(page, true);
  let previousWidth = paper.clientWidth;
  const observer = new ResizeObserver(() => {
    if (previousWidth === paper.clientWidth) return;
    previousWidth = paper.clientWidth;
    clearTimeout(timer);
    timer = setTimeout(() => show(page, true), 150);
  });
  observer.observe(paper);
  return {
    show,
    highlight: (id) => {
      active = id;
      paintCues();
    },
    page: () => page,
    destroy: () => {
      disposed = true;
      clearTimeout(timer);
      observer.disconnect();
      rendering?.cancel();
      task.destroy().catch(() => {});
    },
  };
}
