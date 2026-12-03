import {
  esc,
  icon,
  catalog,
  lectures,
  json,
  go,
  get,
  put,
  clock,
  button,
  niceDate,
} from "./common.js";
import { lecturePlayer } from "./lecture-player.js";

export function matchAt(anchors, time, preferred) {
  // A point stays visible for one second of playback. Keep fractional source cues precise.
  const covers = (a) => {
    if (time < a.start) return false;
    if (a.end === null) return time < a.start + 1;
    return Number.isInteger(a.end) ? time < a.end + 1 : time <= a.end;
  };
  const hit = anchors.find((a) => a.id === preferred && covers(a));
  if (hit) return hit;
  return (
    anchors
      .filter(covers)
      .sort(
        (a, b) =>
          (a.end ?? a.start) - a.start - ((b.end ?? b.start) - b.start) ||
          b.start - a.start,
      )[0] || null
  );
}
export async function workspace(host, params) {
  const [lib, recordings] = await Promise.all([catalog(), lectures()]);
  if (
    !params.has("guide") &&
    !params.has("video") &&
    get("lastWorkspaceVideo", null)
  ) {
    params.set("video", get("lastWorkspaceVideo", null));
  }
  const supplied = recordings.find((r) => r.id === params.get("video"));
  const id = params.get("guide") || get("lastGuide", "s25-comprehensive");
  const guide = params.has("video")
    ? lib.guides.find(
        (g) => g.video === supplied?.id && g.edition === "comprehensive",
      )
    : lib.guides.find((g) => g.id === id);
  if (!guide && !supplied) {
    host.innerHTML =
      '<h1>Guide or lecture unavailable</h1><p><a href="#lectures">Browse the lecture library</a></p>';
    return;
  }
  const video = guide?.video || supplied.id,
    data = guide ? await json(guide.detail) : { sections: [] };
  if (!host.isConnected) return;
  const lecture =
    recordings.find((r) => r.id === video) ||
    recordings.find((r) => r.alternateGuideVideoId === video);
  if (guide) put("lastGuide", guide.id);
  put("lastWorkspaceVideo", guide ? null : video);
  const memory = get("reader." + guide?.id, {}),
    position = get("video." + video, 0);
  const anchors = data.sections.flatMap((s) =>
    s.anchors.map((a) => ({ ...a, section: s.id, title: s.title })),
  );
  const requested = anchors.find((a) => a.id === params.get("cue"));
  let format = params.get("format") || memory.format || "md",
    mode = get("mode", "auto"),
    paused = false,
    selected = null,
    actual = null,
    preferred = requested?.id,
    pdf = null,
    fmtGeneration = 0,
    dead = false,
    saveTimer,
    queueFollow = false;
  if (format !== "pdf") format = "md";
  const title = guide?.title || lecture.topic;
  const sessions = [...new Set(lib.guides.map((g) => g.session))];
  const desc = guide
    ? `Session ${guide.session} · ${guide.edition} edition`
    : "Original recording · Guide unavailable";
  const same = lib.guides.filter((g) => g.session === guide?.session);
  host.innerHTML = `<header class="workspace-head"><div class="eyebrow">Study workspace ${lecture ? " · " + niceDate(lecture.date) : ""}</div><h1>${esc(title)}</h1><p class="muted">${esc(desc)}</p></header>
  <div class="workspace-select controls"><label>Study session<select id="session"><option value="">Select a session</option>${sessions.map((n) => `<option value="${n}" ${n === guide?.session ? "selected" : ""}>Session ${n}</option>`).join("")}</select></label>
  ${guide ? `<label>Guide edition<select id="edition">${same.map((g) => `<option value="${g.id}" ${g.id === guide.id ? "selected" : ""}>${g.edition === "comprehensive" ? "Comprehensive" : "Supplemental"}</option>`).join("")}</select></label>` : ""}
  <a class="text-btn" href="#lectures">${icon("headphones", 15)} All lectures</a>
  ${get("searchState", {}).q ? button("#search", "Return to search results", "search", "text-btn") : ""}
  ${guide ? `<label class="panel-width">Panel width<input type="range" min="27" max="65" value="${Math.min(65, Math.max(27, get("split", 38)))}" aria-label="Lecture panel width"></label>` : ""}</div>
  <div class="study-split ${guide ? "" : "video-only"}"><section class="video-panel"><div class="paneltop"><h2>${icon("headphones")} Lecture</h2><button data-expand="video" class="iconbtn" aria-label="Expand lecture">${icon("expand", 17)}</button></div><div id="player-pane"></div>
  ${guide ? `<div class="sync-controls"><h3>${icon("link", 17)} Lecture sync</h3><label>Follow mode<select id="follow"><option value="auto">Auto-follow</option><option value="highlight">Highlight only</option><option value="independent">Independent reading</option></select></label><div class="row"><button id="sync-pause" aria-pressed="false">Pause sync</button><button id="sync-return">Return to current lecture position</button></div><p class="sync-state" role="status">Start the embedded lecture to follow its position.</p></div>` : `<p class="notice">${esc(supplied.note || "No verified study guide accompanies this recording.")}</p>`}
  </section>${guide ? `<section class="reader-panel"><div class="paneltop"><h2>${icon("book-open")} Guide reader</h2><button data-expand="reader" class="iconbtn" aria-label="Expand reader">${icon("expand", 17)}</button></div><div class="reader-tools"><div class="seg" aria-label="Reader format"><button data-format="md">Markdown</button><button data-format="pdf">PDF</button></div><a href="${esc(guide.mdSource)}" target="_blank" rel="noopener">Markdown source</a><a href="${esc(guide.pdfSource)}" target="_blank" rel="noopener">PDF source</a></div><div class="section-jump"></div><div id="reader-scroll" class="reader-scroll" tabindex="0" aria-label="Guide reading area"><div id="reader"></div></div></section>` : ""}</div>`;
  const $ = (s) => host.querySelector(s),
    split = $(".study-split"),
    scroller = $("#reader-scroll"),
    reader = $("#reader");
  const player = lecturePlayer($("#player-pane"), video, position, (sec) => {
    if (actual === null || Math.floor(sec) !== Math.floor(actual)) {
      put("video." + video, Math.floor(sec));
    }
    actual = sec;
    sync();
  });
  const range = $(".panel-width input");
  if (range) {
    const resize = () => {
      split.style.setProperty("--left", range.value + "%");
      put("split", Number(range.value));
    };
    range.oninput = resize;
    resize();
  }
  host.querySelectorAll("[data-expand]").forEach(
    (b) =>
      (b.onclick = () => {
        const on = split.dataset.expanded !== b.dataset.expand;
        split.dataset.expanded = on ? b.dataset.expand : "";
        host.querySelectorAll("[data-expand]").forEach((o) => {
          const open = split.dataset.expanded === o.dataset.expand;
          o.setAttribute("aria-pressed", String(open));
          o.setAttribute(
            "aria-label",
            (open ? "Restore " : "Expand ") + o.dataset.expand,
          );
          o.innerHTML = icon(open ? "shrink" : "expand", 17);
        });
      }),
  );
  $("#session").onchange = (e) => {
    const other =
      lib.guides.find(
        (g) =>
          g.session === Number(e.target.value) &&
          g.edition === (guide?.edition || "comprehensive"),
      ) || lib.guides.find((g) => g.session === Number(e.target.value));
    if (other) location.hash = go("workspace", { guide: other.id });
  };
  if (!guide) return () => player.destroy();
  $("#edition").onchange = (e) =>
    (location.hash = go("workspace", { guide: e.target.value, format }));
  const remember = () => {
    memory.format = format;
    if (format === "md") memory.scroll = scroller.scrollTop;
    put("reader." + guide.id, memory);
  };
  function scrollToTarget(el) {
    if (!el) return;
    scroller.scrollTop +=
      el.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      16;
  }
  function clearHighlight() {
    reader
      .querySelectorAll(".current-cue,.current-passage")
      .forEach((n) => n.classList.remove("current-cue", "current-passage"));
    pdf?.highlight(null);
  }
  function paint(a, move) {
    clearHighlight();
    if (!a) return;
    if (format === "pdf") {
      if (a.page && move && pdf?.page() !== a.page) {
        pdf?.show(a.page);
        scroller.scrollTop = 0;
      }
      if (a.page) pdf?.highlight(a.id);
    } else {
      const el = reader.querySelector("#" + CSS.escape(a.id));
      el?.classList.add("current-cue");
      const passage = el?.closest("p,li,td,h1,h2,h3,h4,h5,h6,blockquote") || el;
      passage?.classList.add("current-passage");
      if (move && el) scrollToTarget(el);
    }
  }
  function sync(force = false) {
    if (
      !guide ||
      actual === null ||
      (!force && (paused || mode === "independent"))
    )
      return;
    const a = matchAt(anchors, actual, preferred),
      key = a?.id || "";
    if (key === selected && !force && !queueFollow) return;
    selected = key;
    queueFollow = false;
    paint(a, force || mode === "auto");
    $(".sync-state").textContent = a
      ? clock(actual) +
        " · " +
        a.title +
        " · " +
        a.label +
        (a.page
          ? " · PDF p. " + a.page
          : format === "pdf"
            ? " · PDF page unverified"
            : "")
      : "No corresponding passage is established at " + clock(actual) + ".";
  }
  function seek(a) {
    if (!a) return;
    preferred = a.id;
    selected = null;
    player.seek(a.start);
    put("video." + video, a.start);
    $(".sync-state").textContent =
      "Requested " +
      a.label +
      " · " +
      a.title +
      (a.page ? " · PDF p. " + a.page : "");
    if (mode !== "independent" && !paused) paint(a, false);
  }
  $("#follow").value = mode;
  $("#follow").onchange = (e) => {
    mode = e.target.value;
    put("mode", mode);
    selected = null;
    if (mode === "independent") {
      clearHighlight();
      $(".sync-state").textContent =
        "Independent reading. Automatic following is off.";
    } else sync();
  };
  $("#sync-pause").onclick = (e) => {
    paused = !paused;
    e.currentTarget.textContent = paused ? "Resume sync" : "Pause sync";
    e.currentTarget.setAttribute("aria-pressed", String(paused));
    selected = null;
    if (paused) $(".sync-state").textContent = "Synchronization paused.";
    else sync();
  };
  $("#sync-return").onclick = () => {
    actual = player.getSeconds();
    if (actual !== null) sync(true);
    else
      $(".sync-state").textContent =
        "Play the embedded recording to establish the current lecture position.";
  };
  scroller.onscroll = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(remember, 180);
  };
  async function showFormat(next, initial = false) {
    if (!initial) remember();
    const token = ++fmtGeneration;
    pdf?.destroy();
    pdf = null;
    format = next;
    memory.format = next;
    put("reader." + guide.id, memory);
    host
      .querySelectorAll("[data-format]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.format === format)),
      );
    $(".section-jump").innerHTML = "";
    reader.replaceChildren();
    scroller.scrollTop = 0;
    if (format === "md") {
      $(".section-jump").innerHTML =
        '<label>Contents <select aria-label="Jump to a section">' +
        data.sections
          .map((s) => `<option value="${s.id}">${esc(s.title)}</option>`)
          .join("") +
        "</select></label>";
      $(".section-jump select").onchange = (e) =>
        scrollToTarget(reader.querySelector("#" + CSS.escape(e.target.value)));
      reader.innerHTML = data.sections
        .map(
          (s) =>
            `<section class="guide-section" id="${s.id}">${s.html}</section>`,
        )
        .join("");
      data.sections.forEach((s) => {
        const section = reader.querySelector("#" + s.id);
        section
          .querySelectorAll("pre,table")
          .forEach((el) => (el.tabIndex = 0));
        section.querySelectorAll("pre").forEach((pre, i) => {
          const c = s.codes[i];
          if (!c) return;
          const a = document.createElement("a");
          a.className = "listing-link";
          a.href = go("code", { guide: guide.id, listing: c.id });
          a.textContent = "Open listing in code explorer";
          pre.after(a);
        });
      });
      const target = initial && (requested || params.get("section"));
      if (target)
        scrollToTarget(
          reader.querySelector(
            "#" + CSS.escape(requested?.id || params.get("section")),
          ),
        );
      else scroller.scrollTop = memory.scroll || 0;
    } else {
      reader.textContent = "Rendering the original PDF…";
      const { pdfReader } = await import("./pdf-reader.js");
      if (dead || token !== fmtGeneration) return;
      const container = document.createElement("div");
      reader.replaceChildren(container);
      const initialPage =
        (initial && requested?.page) ||
        (!initial &&
          mode === "auto" &&
          anchors.find((a) => a.id === selected)?.page) ||
        memory.page ||
        1;
      const rendered = await pdfReader(
        container,
        guide,
        anchors,
        initialPage,
        (n) => {
          memory.page = n;
          put("reader." + guide.id, memory);
        },
        seek,
      );
      if (dead || token !== fmtGeneration) {
        rendered.destroy();
        return;
      }
      pdf = rendered;
    }
    selected = null;
    queueFollow = true;
    if (actual !== null) sync();
  }
  reader.onclick = (e) => {
    const el = e.target.closest("[data-anchor]");
    if (el && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      seek(anchors.find((a) => a.id === el.dataset.anchor));
    }
  };
  host.querySelectorAll("[data-format]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.format !== format)
          showFormat(b.dataset.format).catch(
            (e) => (reader.textContent = e.message),
          );
      }),
  );
  await showFormat(format, true);
  if (requested && params.get("play") === "1") seek(requested);
  return () => {
    dead = true;
    fmtGeneration++;
    clearTimeout(saveTimer);
    remember();
    player.destroy();
    pdf?.destroy();
  };
}
