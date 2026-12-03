import { icon, button, originalRepo, get, go } from "./common.js";
const cards = [
  [
    "workspace",
    "book-open",
    "Read & watch",
    "Study workspace",
    "Read annotated guides alongside the lecture. Follow a timestamp in either direction.",
    "sage",
  ],
  [
    "search",
    "search",
    "Find a passage",
    "Knowledge explorer",
    "Search definitions, worked examples and exact Python syntax across every edition.",
    "peach",
  ],
  [
    "code",
    "square-terminal",
    "Work with code",
    "Code explorer",
    "Inspect original listings, edit a working copy and run Python in your browser.",
    "lilac",
  ],
  [
    "lab",
    "workflow",
    "Trace a concept",
    "Visual learning lab",
    "Step through a linked list, a sort or a bitwise operation and watch the state change.",
    "blue",
  ],
];
export function home(host) {
  const last = get("lastGuide", null);
  host.innerHTML = `<section class="hero"><div class="hero-copy"><div class="course-tag"><i></i> CSCS1240 <b> / </b> FALL 2026</div><h1>Python<br>Learning Studio<span>.</span></h1><p>Your study companion for Structure and Object Oriented Problem Solving at Corning Community College.</p><span class="hero-credit">Professor Joe Oppenheim</span><div class="actions">${button("#workspace", last ? "Resume workspace" : "Open workspace", "book-open", "btn primary")}${button("#lectures", "Lecture library", "play", "btn ghost")}</div></div>
 <div class="traceboard" aria-label="Original Studio illustration of iterating over a list">
 <div class="tracehead"><span>${icon("square-terminal", 17)} reference_trace.py</span><span>PYTHON</span></div>
 <div class="tracecode"><div><em>1</em><code>items = [<b>"A"</b>, <b>"B"</b>, <b>"C"</b>]</code></div><div><em>2</em><code><i>for</i> item <i>in</i> items:</code></div><div><em>3</em><code>    <strong>print</strong>(item)</code></div></div>
 <div class="tracebottom"><div class="trace-caption"><span>Iteration trace</span><span id="trace-count">1 / 3</span></div><div class="nodes" aria-hidden="true">${["A", "B", "C"].map((l, i) => `<span class="node ${i === 0 ? "active" : ""}"><small>[${i}]</small>${l}</span>`).join('<i class="wire"></i>')}</div>
 <div class="trace-foot"><samp id="sample-state" aria-live="polite">item = "A"</samp><button id="sample-step">${icon("skip-forward", 14)} Step</button></div></div></div></section>
 <div class="metrics">${[
   ["headphones", "36", "Lecture recordings"],
   ["book-open", "32", "Guide editions"],
   ["square-terminal", "668", "Python listings"],
   ["layers", "421", "Instructional tables"],
 ]
   .map(
     ([i, n, t]) =>
       `<div>${icon(i, 23)}<span><strong>${n}</strong><small>${t}</small></span></div>`,
   )
   .join("")}</div>
 <section class="tools-section"><div class="section-title"><div><div class="eyebrow">Workspace directory</div><h2>Explore the studio</h2></div></div><div class="cards">${cards.map(([url, i, k, title, desc, color]) => `<a class="toolcard" href="#${url}"><div class="cardtop"><span class="iconbox ${color}">${icon(i, 24)}</span>${icon("chevron-right", 17)}</div><h3>${title}</h3><p>${desc}</p></a>`).join("")}</div></section>
 <section class="featured"><div class="feature-icon">${icon("list-tree", 38)}</div><div><div class="eyebrow">Session 25 · October 28</div><h2>Counting and indexing a doubly linked list</h2><p>Trace <code>count</code> and <code>at</code>, then revisit the instructor’s discussion of operator overloading.</p></div>${button(go("workspace", { guide: "s25-comprehensive" }), "Study session", "book-open")}</section>
 <section class="source-area"><div><div class="eyebrow">Original resources</div><h2>Study-guide library</h2><p>The 24 comprehensive guides and eight supplemental editions preserve annotated code, execution tables, syntax references, debugging methods and worked examples.</p><div class="source-links">${[
   ["Comprehensive PDFs", "sessions pdf"],
   ["Comprehensive Markdown", "sessions md"],
   ["Supplemental PDFs", "supplemental pdf"],
   ["Supplemental Markdown", "supplemental md"],
 ]
   .map(([l, p]) =>
     button(
       originalRepo + "/tree/main/" + encodeURIComponent(p),
       l,
       "external-link",
       "text-btn",
     ),
   )
   .join(
     "",
   )}</div></div><aside><div class="eyebrow">Course &amp; credits</div><h3>CSCS1240</h3><p>Professor Joe Oppenheim<br>Corning Community College<br>Fall 2026</p><a href="#story">Behind the study guides</a></aside></section>
 <p class="notice"><strong>Independent study resource.</strong> AI-assisted materials can contain errors. Check disputed details against the original lecture and your instructor’s guidance. This project has no official college endorsement. The interactive trace above is a Studio-authored example.</p>`;
  let step = 0;
  host.querySelector("#sample-step").onclick = () => {
    step = (step + 1) % 3;
    host
      .querySelectorAll(".node")
      .forEach((n, i) => n.classList.toggle("active", step === i));
    host.querySelector("#trace-count").textContent = step + 1 + " / 3";
    host.querySelector("#sample-state").textContent =
      'item = "' + "ABC"[step] + '"';
  };
}
