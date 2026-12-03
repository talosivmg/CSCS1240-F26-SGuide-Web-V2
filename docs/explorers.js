import {
  esc,
  icon,
  catalog,
  lectures as loadLectures,
  json,
  go,
  get,
  put,
  button,
  heading,
  mark,
  niceDate,
} from "./common.js";
const relatedSets = [
  ["linked list", "node", "_next", "_prev"],
  ["operator overloading", "subscription", "__getitem__"],
  ["iteration", "iterator", "__iter__", "generator"],
  ["binary", "base two", "bitwise"],
  ["initialization", "constructor", "__init__"],
  ["reference", "alias", "identity"],
  ["file i/o", "open(", "readline", "write("],
];
const unique = (a) => [...new Set(a)];
const lower = (s) => String(s).toLowerCase();
const select = (v, a) => (String(v) === String(a) ? "selected" : "");
const langName = (s) => s || "Unlabeled";
function selection(lib, chosen) {
  return lib.guides
    .map(
      (g) =>
        `<option value="${g.id}" ${select(g.id, chosen)}>S${g.session} · ${esc(g.edition)} · ${esc(g.title)}</option>`,
    )
    .join("");
}
function termList(q, mode) {
  if (mode === "exact") return q ? [q] : [];
  return (q.match(/"[^"]+"|\S+/g) || [])
    .map((w) =>
      w.startsWith('"') && w.endsWith('"') && w.length > 2 ? w.slice(1, -1) : w,
    )
    .filter(Boolean);
}
function excerpt(text, terms) {
  const lc = lower(text),
    positions = terms.map((t) => lc.indexOf(lower(t))).filter((n) => n >= 0);
  const at = positions.length ? Math.min(...positions) : 0,
    from = Math.max(0, at - 75),
    to = Math.min(text.length, Math.max(at + 140, from + 250));
  return (
    (from ? "…" : "") +
    mark(text.slice(from, to), terms) +
    (to < text.length ? "…" : "")
  );
}
export async function search(host, params) {
  const [lib, items] = await Promise.all([catalog(), json("data/search.json")]);
  const guides = new Map(lib.guides.map((g) => [g.id, g]));
  const state = {
    q: "",
    mode: "exact",
    edition: "",
    session: "",
    related: false,
    ...get("searchState", {}),
  };
  for (const k of ["q", "mode", "session", "edition"])
    if (params.has(k)) state[k] = params.get(k);
  host.innerHTML =
    heading(
      "Learning tools",
      "Knowledge explorer",
      "Find the words, syntax or explanation you remember, then open the guide at the matching passage.",
    ) +
    `<form class="filterbar" role="search"><label class="grow">Search guide text<input type="search" id="query" placeholder="Try operator overloading or __iter__" value="${esc(state.q)}"></label><label>Match<select id="match"><option value="exact">Exact text</option><option value="words">All words / phrases</option></select></label><label>Session<select id="filter-session"><option value="">All sessions</option>${unique(
      lib.guides.map((g) => g.session),
    )
      .map((n) => `<option value="${n}">Session ${n}</option>`)
      .join(
        "",
      )}</select></label><label>Edition<select id="filter-edition"><option value="">All editions</option><option>comprehensive</option><option>supplemental</option></select></label><button class="btn" type="submit">${icon("search", 15)} Search</button></form><label class="filters-note"><input type="checkbox" id="related"> Include related concepts from the Studio glossary</label><div class="listcount" role="status"></div><div class="results"></div><button class="more" hidden>Show more matches</button>`;
  const $ = (s) => host.querySelector(s);
  $("#match").value = state.mode;
  $("#filter-edition").value = state.edition;
  $("#filter-session").value = state.session;
  $("#related").checked = state.related;
  let version = 0,
    limit = params.size ? 16 : state.limit || 16,
    timer;
  async function update() {
    const token = ++version;
    Object.assign(state, {
      q: $("#query").value,
      mode: $("#match").value,
      edition: $("#filter-edition").value,
      session: $("#filter-session").value,
      related: $("#related").checked,
    });
    put("searchState", state);
    const q = state.q.trim(),
      terms = termList(q, state.mode),
      lcTerms = terms.map(lower);
    const concepts =
      state.related && q
        ? unique(
            relatedSets
              .filter((group) => group.includes(lower(q)))
              .flat()
              .filter((term) => term !== lower(q)),
          )
        : [];
    const rows = [];
    for (const entry of items) {
      const guide = guides.get(entry.guide);
      if (
        (state.session && guide.session !== Number(state.session)) ||
        (state.edition && guide.edition !== state.edition)
      )
        continue;
      const source = lower(entry.text),
        title = lower(entry.title);
      const literal = lcTerms.every(
        (w) => source.includes(w) || title.includes(w),
      );
      const which = literal
        ? terms
        : concepts.filter((w) => source.includes(w));
      if (!literal && !which.length) continue;
      const score =
        (literal ? 100 : 0) +
        (q && title.includes(lower(q)) ? 25 : 0) +
        (q && source.includes(lower(q)) ? 6 : 0);
      rows.push({ entry, guide, literal, which, score });
    }
    rows.sort((a, b) => b.score - a.score || a.guide.session - b.guide.session);
    $(".listcount").textContent = q
      ? rows.length.toLocaleString() + " matching sections"
      : "Browse " + rows.length.toLocaleString() + " indexed sections";
    const visible = rows.slice(0, limit);
    $(".results").innerHTML =
      visible
        .map(
          ({ entry, guide, literal, which }, i) =>
            `<article class="result"><div class="meta">Session ${guide.session} · ${esc(guide.edition)}${q ? " · " + (literal ? "Literal match" : "Related concept") : ""}</div><h2><a href="${esc(go("workspace", { guide: guide.id, section: entry.section, format: "md" }))}">${mark(entry.title, which)}</a></h2><p>${excerpt(entry.text, which)}</p><div class="row">${button(go("workspace", { guide: guide.id, section: entry.section, format: "md" }), "Read section", "book-open", "text-btn")}<span id="seek-${i}"></span><a href="${guide.md}">Markdown</a><a href="${guide.pdf}">Original PDF</a></div></article>`,
        )
        .join("") ||
      '<p class="surface">No sections match these terms and filters.</p>';
    $(".more").hidden = rows.length <= limit;
    if (!q) return;
    await Promise.all(
      visible.map(async ({ entry, guide, which }, i) => {
        const detail = await json(guide.detail);
        if (token !== version || !host.isConnected) return;
        const cues =
          detail.sections.find((s) => s.id === entry.section)?.anchors || [];
        const related = cues.filter((a) =>
          which.every((w) => lower(a.context).includes(lower(w))),
        );
        if (!related.length) return;
        const cue = related.find((a) => a.end !== null) || related[0];
        const span = $("#seek-" + i);
        span.innerHTML =
          button(
            go("workspace", {
              guide: guide.id,
              cue: cue.id,
              section: entry.section,
              format: "md",
              play: 1,
            }),
            "Seek " + cue.label,
            "play",
            "text-btn",
          ) +
          " " +
          (cue.page
            ? button(
                go("workspace", {
                  guide: guide.id,
                  cue: cue.id,
                  format: "pdf",
                }),
                "PDF p. " + cue.page,
                "file-text",
                "text-btn",
              )
            : "");
      }),
    );
  }
  function change() {
    limit = 16;
    clearTimeout(timer);
    timer = setTimeout(update, 90);
  }
  $("form").onsubmit = (e) => {
    e.preventDefault();
    clearTimeout(timer);
    limit = 16;
    update();
  };
  $("#query").oninput = change;
  host
    .querySelectorAll("select,input[type=checkbox]")
    .forEach((el) => (el.onchange = change));
  $(".more").onclick = () => {
    limit += 24;
    update();
  };
  await update();
  if (!params.size && host.isConnected && state.scroll)
    window.scrollTo(0, state.scroll);
  return () => {
    if (host.isConnected)
      put("searchState", {
        ...state,
        q: $("#query").value,
        limit,
        scroll: window.scrollY,
      });
    clearTimeout(timer);
    version++;
  };
}
export async function lectures(host) {
  const records = await loadLectures();
  const state = get("lectureFilter", { q: "", scope: "" });
  host.innerHTML =
    heading(
      "Course recordings",
      "Lecture library",
      "All 36 supplied recordings in class-date order. Open a lecture beside its verified guide or watch the original on YouTube.",
    ) +
    `<div class="filterbar"><label class="grow">Search lectures<input type="search" id="lecture-query" value="${esc(state.q)}" placeholder="Topic, session, date or video ID"></label><label>Guide availability<select id="lecture-scope"><option value="">All recordings</option><option value="paired">With matching guide</option><option value="other">Without matching guide</option></select></label></div><p class="listcount" role="status"></p><div class="lecture-list"></div>`;
  const query = host.querySelector("input"),
    scope = host.querySelector("select");
  scope.value = state.scope;
  function draw() {
    put("lectureFilter", { q: query.value, scope: scope.value });
    const q = lower(query.value.trim());
    const found = records.filter(
      (r) =>
        (!scope.value ||
          Boolean(r.guideSession) === (scope.value === "paired")) &&
        lower(
          [
            r.topic,
            r.suppliedTopic,
            r.providerTitle,
            r.id,
            r.date,
            niceDate(r.date),
            r.bonus ? "bonus" : "",
            r.session ? "session " + r.session : "",
            r.note,
          ].join(" "),
        ).includes(q),
    );
    host.querySelector(".listcount").textContent =
      found.length + " of 36 recordings";
    host.querySelector(".lecture-list").innerHTML =
      found
        .map(
          (r) =>
            `<article class="lecture-row"><div class="lecture-date">${niceDate(r.date)}</div><div><div class="meta">${r.bonus ? "Bonus · " : ""}${r.session ? "Session " + r.session : "Course identity conflict"} · ${r.guideSession ? "Guide available" : "No matching guide"}</div><h2>${esc(r.topic)}</h2>${r.note ? "<p>" + esc(r.note) + "</p>" : ""}<details><summary>Recording details</summary><p>${esc(r.providerTitle)} · ${esc(r.publisher)} · Published ${esc(r.providerDate)}<br>Topic evidence · ${esc(r.topicSource)}</p></details></div><div class="lecture-actions">${button(go("workspace", { video: r.id }), "Open lecture", "play", "text-btn")}<a href="${esc(r.url)}" target="_blank" rel="noopener">YouTube</a>${r.alternateGuideSession ? button(go("workspace", { guide: "s" + r.alternateGuideSession + "-comprehensive" }), "Verified Session " + r.alternateGuideSession, "book-open", "text-btn") : ""}</div></article>`,
        )
        .join("") || '<p class="surface">No lectures match.</p>';
  }
  query.oninput = scope.onchange = draw;
  draw();
}
const tokenRx =
  /(#[^\n]*|(?:'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield|match|case)\b|\b\d+(?:\.\d+)?\b)/g;
function numbered(source, python) {
  const lines = [""];
  let at = 0;
  const piece = (str, cls) =>
    str.split("\n").forEach((s, i) => {
      if (i) lines.push("");
      lines[lines.length - 1] += cls
        ? '<span class="tok-' + cls + '">' + esc(s) + "</span>"
        : esc(s);
    });
  if (python)
    for (const m of source.matchAll(tokenRx)) {
      piece(source.slice(at, m.index));
      const v = m[0];
      piece(
        v,
        v[0] === "#"
          ? "comment"
          : /["']/.test(v[0])
            ? "str"
            : /^\d/.test(v)
              ? "num"
              : "keyword",
      );
      at = m.index + v.length;
    }
  piece(source.slice(at));
  return lines
    .map(
      (l, i) =>
        '<span class="line"><span aria-hidden="true" class="ln">' +
        (i + 1) +
        "</span>" +
        l +
        "</span>",
    )
    .join("");
}
export async function code(host, params) {
  const lib = await catalog(),
    saved = get("codeState", {}),
    starting =
      params.get("guide") ||
      saved.guide ||
      get("lastGuide", "s25-comprehensive");
  const state = {
    guide:
      lib.guides.some((g) => g.id === starting) || starting === "all"
        ? starting
        : lib.guides[0].id,
    q: params.has("listing") ? "" : saved.q || "",
    lang: params.has("listing") ? "" : saved.lang || "",
    listing: params.get("listing") || saved.listing,
  };
  host.innerHTML =
    heading(
      "Learning tools",
      "Code explorer",
      "Read a complete source listing and its teaching context. Open a Python working copy to edit and execute it.",
    ) +
    `<div class="filterbar"><label>Source guide<select id="code-guide"><option value="all">All guides</option>${selection(lib, state.guide)}</select></label><label class="grow">Find in listings<input type="search" placeholder="Code, comments or explanation" value="${esc(state.q)}"></label><label>Language<select id="code-lang"><option value="">All listings</option><option value="python">Python</option><option value="text">Text / output</option><option value="powershell">PowerShell</option><option value="pycon">Python console</option><option value="c">C</option></select></label></div><div class="code-layout"><section class="surface listing-index" aria-label="Listings"><div class="listcount" role="status"></div><div class="choices"></div><button class="more" hidden>More listings</button></section><section class="surface code-detail" aria-label="Selected listing"></section></div>`;
  const $ = (s) => host.querySelector(s);
  $("#code-guide").value = state.guide;
  $("#code-lang").value = state.lang;
  let generation = 0,
    limit = 40,
    all = [],
    filtered = [],
    current,
    disposeRunner,
    activeToken = 0;
  function detail(row) {
    disposeRunner?.();
    disposeRunner = null;
    const token = ++activeToken;
    current = row;
    const box = $(".code-detail");
    if (!row) {
      box.textContent = "Select a matching listing.";
      return;
    }
    const { g, s, c } = row;
    state.listing = c.id;
    put("codeState", { ...state });
    const python = c.language === "python";
    box.innerHTML = `<div class="meta">S${g.session} · ${esc(g.edition)} · ${esc(langName(c.language))} · Source line ${c.line}</div><h2>${esc(s.title)}</h2><p class="listing-quote muted">${esc(c.label || "Source listing")}</p><div class="row"><button data-copy>Copy listing</button><a href="${esc(g.mdSource)}#L${c.line}" target="_blank" rel="noopener">Original source</a><a href="${esc(go("workspace", { guide: g.id, section: s.id, format: "md" }))}">Read section</a></div><pre class="source-code" tabindex="0"><code>${numbered(c.source, python)}</code></pre><details><summary>Guide explanation, outputs &amp; tables</summary><div class="details-body">${s.html}</div></details>${python ? '<button class="btn" data-work>Open editable Python workspace</button><div class="runner-host"></div>' : '<p class="muted">This listing preserves the original ' + esc(langName(c.language)) + " material.</p>"}`;
    box
      .querySelectorAll(".details-body pre,.details-body table")
      .forEach((el) => (el.tabIndex = 0));
    box.querySelector("[data-copy]").onclick = async (e) => {
      const b = e.currentTarget;
      try {
        await navigator.clipboard.writeText(c.source);
        b.textContent = "Copied";
      } catch {
        b.textContent = "Select the source to copy";
      }
    };
    box.querySelector("[data-work]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const { mountRunner } = await import("./python.js");
      if (token !== activeToken) return;
      disposeRunner = mountRunner(box.querySelector(".runner-host"), c.source);
      b.hidden = true;
    });
    $(".choices")
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(filtered[Number(b.dataset.row)] === row),
        ),
      );
  }
  function list(reset = true) {
    state.q = host.querySelector("input").value;
    state.lang = $("#code-lang").value;
    if (reset) limit = 40;
    const q = lower(state.q.trim());
    filtered = all.filter(
      ({ c, s }) =>
        (!state.lang || lower(c.language) === state.lang) &&
        lower([c.source, c.label, s.title].join(" ")).includes(q),
    );
    $(".listcount").textContent = filtered.length + " listings";
    $(".choices").innerHTML = filtered
      .slice(0, limit)
      .map(
        ({ g, s, c }, i) =>
          `<button class="list-choice" data-row="${i}"><small>S${g.session} · L${c.line} · ${esc(langName(c.language))}</small>${esc(s.title)}</button>`,
      )
      .join("");
    $(".more").hidden = limit >= filtered.length;
    const selected = filtered.includes(current)
      ? current
      : filtered.find((r) => r.c.id === state.listing) || filtered[0];
    if (selected !== current || !selected) detail(selected);
    else
      $(".choices")
        .querySelectorAll("button")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(filtered[Number(b.dataset.row)] === current),
          ),
        );
    put("codeState", { ...state });
  }
  async function changeGuide() {
    const token = ++generation;
    state.guide = $("#code-guide").value;
    const selected =
      state.guide === "all"
        ? lib.guides
        : lib.guides.filter((g) => g.id === state.guide);
    const sets = await Promise.all(
      selected.map(async (g) =>
        (await json(g.detail)).sections.flatMap((s) =>
          s.codes.map((c) => ({ g, s, c })),
        ),
      ),
    );
    if (token !== generation) return;
    all = sets.flat();
    list();
  }
  $(".choices").onclick = (e) => {
    const b = e.target.closest("[data-row]");
    if (b) detail(filtered[Number(b.dataset.row)]);
  };
  $(".more").onclick = () => {
    limit += 40;
    list(false);
  };
  $("#code-guide").onchange = changeGuide;
  $("#code-lang").onchange = () => list();
  host.querySelector("input").oninput = () => list();
  await changeGuide();
  return () => {
    generation++;
    activeToken++;
    disposeRunner?.();
  };
}
