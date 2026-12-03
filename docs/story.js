import {go, icon, originalRepo} from "./common.js";

const process = [
  {
    name: "Collect the evidence",
    title: "Put the recording on a timeline",
    text: "The author started with one lecture URL and its session number. Automatic captions provided a rough timeline. Screen captures supplied the Python spelling, indentation and terminal output that a transcript could miss.",
    source: "Recorded speech + editor and terminal frames",
    result: "A set of time-aligned observations",
    question: "Which statement is on screen when the instructor explains it?"
  },
  {
    name: "Match code to output",
    title: "Check which revision actually ran",
    text: "A terminal can hold yesterday’s output while the editor shows a new change. The guide compares the visible buffer, saved revision and terminal command before connecting a result to a listing. A gap between frames stays a gap in the account.",
    source: "Caption cues + visible revision + run command",
    result: "A classroom listing with evidence for its output",
    question: "Did the displayed result come from this version of the code?"
  },
  {
    name: "Build a worked example",
    title: "Follow one value through the program",
    text: "The teaching companion places original listings alongside labeled explanations. Comments identify the line that changes a reference or returns a value. Trace tables let a reader follow one object at a time and predict the next step.",
    source: "Verified listing + classroom explanation",
    result: "An annotated example and a state trace",
    question: "When a name moves to the next node, which links still point to the same objects?"
  },
  {
    name: "Check both editions",
    title: "Read it as a student would",
    text: "The final checks compare code and tables with the working source, distinguish predicted results from classroom runs, and inspect the printed pages. The comprehensive guide keeps the full account. A supplemental edition, when available, gives students a shorter route through its technical examples.",
    source: "Source notes + editable Markdown",
    result: "A readable guide in Markdown and PDF",
    question: "Can a reader recover the original example, its evidence and its limits?"
  }
];

const gallery = [
  {
    file: "case-study",
    label: "The production case study",
    alt: "Case study cover showing a classroom listing next to apple, banana and grape at indexes zero, one and two.",
    caption: "The cover pairs the Session 25 editor with a three-node trace. Moving twice from apple reaches grape at index two.",
    credit: "AI Study Guide Production Case Study · cover, November 2026"
  },
  {
    file: "evolution",
    label: "The evolution roadmap",
    alt: "Roadmap tracing the original recording through a comprehensive Hermes guide and successive code-focused companion editions.",
    caption: "The roadmap follows the move from a comprehensive source guide to compact companions with layered comments, syntax references and execution tables. Its grades record the author’s document reviews.",
    credit: "AI Study Guide Evolution Roadmap · educational source collection"
  }
];

function workflow(container) {
  const buttons = [...container.querySelectorAll("[data-stage]")];
  const panel = container.querySelector("#story-step");
  function select(index, focus = false) {
    const stage = process[index];
    buttons.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", buttons[index].id);
    panel.innerHTML = `<div class="story-stage-meta">Stage ${index + 1} of ${process.length}</div>
      <h3>${stage.title}</h3><p>${stage.text}</p>
      <dl class="story-evidence"><div><dt>Start with</dt><dd>${stage.source}</dd></div><div><dt>Produce</dt><dd>${stage.result}</dd></div></dl>
      <p class="story-question">${icon("search", 17)} <span>${stage.question}</span></p>`;
    if (focus) buttons[index].focus();
  }
  buttons.forEach((button, i) => {
    button.onclick = () => select(i);
    button.onkeydown = event => {
      const next = {ArrowDown: (i + 1) % buttons.length, ArrowUp: (i + buttons.length - 1) % buttons.length, Home: 0, End: buttons.length - 1}[event.key];
      if (next !== undefined) {event.preventDefault(); select(next, true);}
    };
  });
  select(0);
}

function bindGallery(container) {
  const modal = container.querySelector(".story-dialog");
  const image = modal.querySelector("img");
  const caption = modal.querySelector("figcaption");
  const title = modal.querySelector("h3");
  container.querySelectorAll("[data-art]").forEach((button, i) => {
    button.onclick = () => {
      const item = gallery[i];
      image.src = "media/story/" + item.file + ".webp";
      image.alt = item.alt;
      title.textContent = item.label;
      caption.textContent = item.caption + " " + item.credit + ".";
      modal.showModal();
    };
  });
  modal.querySelector("button").onclick = () => modal.close();
  modal.onclick = e => { if (e.target === modal) modal.close(); };
}

export async function renderStory(container) {
  container.innerHTML = `
    <header class="story-header">
      <div><div class="eyebrow">Production journey</div><h1>Behind the study guides</h1>
        <p>A paused lecture can show a Python editor, a terminal and an unfinished idea at the same time. These companions grew out of a student’s need to connect the three.</p>
      </div>
      <figure class="story-trace">
        <figcaption>Worked trace <span>Session 25</span></figcaption>
        <div class="story-nodes"><span>apple<small>index 0</small></span><i aria-hidden="true"></i><span>banana<small>index 1</small></span><i aria-hidden="true"></i><span>grape<small>index 2</small></span></div>
        <p>Two link traversals from apple reach grape.</p>
      </figure>
    </header>
    <section aria-labelledby="story-workflow-title">
      <h2 id="story-workflow-title">From classroom recording to study guide</h2>
      <div class="story-workflow">
        <div role="tablist" aria-label="Production stages" aria-orientation="vertical" class="story-tabs">
          ${process.map((s,i) => `<button role="tab" type="button" id="story-tab-${i}" aria-controls="story-step" data-stage="${i}"><span>${i+1}</span>${s.name}</button>`).join("")}
        </div>
        <div class="story-panel" id="story-step" role="tabpanel" tabindex="0"></div>
      </div>
    </section>
    <section class="story-case" aria-labelledby="story-case-title">
      <div><div class="eyebrow">Inside Session 25</div><h2 id="story-case-title">A line of code can be a proposal</h2>
        <p>At 51:46 the instructor discusses giving a linked-list class its own bracket behavior. The driver shows the intended syntax. The recording establishes a design discussion. A working implementation of subscription is absent from the demonstrated class.</p>
        <a class="btn" href="${go("workspace", {guide:"s25-comprehensive",section:"sec-15"})}">${icon("book-open",17)}Read the guide passage</a>
        <a class="story-source-link" href="https://youtu.be/eU49LGG63rM?t=3106">Watch at 51:46</a>
      </div><aside><strong>What the editor shows</strong><p>A line using bracket access in the driver.</p><strong>What the guide can report</strong><p>The instructor proposed operator overloading and explained the current class’s limitation.</p></aside>
    </section>
    <section aria-labelledby="story-evolution-title"><h2 id="story-evolution-title">How the guides evolved</h2>
      <div class="story-milestones">
        <article><h3>One recording, several drafts</h3><p>Session 24 became a comparison exercise. Short definitions helped with review, comments explained individual statements, and longer accounts preserved the order of edits and runs.</p></article>
        <article><h3>A reusable master guide</h3><p>The Hermes workflow brought the evidence rules into one specification. The same process was applied to counting linked nodes, tracking file state and studying Kivy callbacks across Sessions 25, 26 and 29.</p></article>
        <article><h3>A focused companion</h3><p>ChatGPT Work experiments used the master Markdown to build a second reading path. The compact editions kept runnable examples, code comments and traces close to the concept under study.</p></article>
      </div>
    </section>
    <section aria-labelledby="story-gallery-title"><h2 id="story-gallery-title">Production gallery</h2>
      <div class="story-gallery">${gallery.map((item,i)=>`<article><button type="button" data-art="${i}" aria-label="Enlarge ${item.label.toLowerCase()}"><img loading="lazy" src="media/story/${item.file}-thumb.webp" alt="${item.alt}"><span>Enlarge image</span></button><div><h3>${item.label}</h3><p>${item.caption}</p><small>${item.credit}</small></div></article>`).join("")}</div>
    </section>
    <section class="story-credits" aria-labelledby="story-credits-title"><h2 id="story-credits-title">Credits and source notes</h2>
      <p>Professor Joe Oppenheim taught CSCS1240 — Structure and Object Oriented Problem Solving at Corning Community College in Fall 2026. The recordings are published by JoesTA. The independent guide author documented the Hermes and ChatGPT Work experiments, including the Terra, SOL and Astra model comparisons.</p>
      <p>This studio’s workflow illustrations and descriptions are newly written. The gallery reproduces two selected images from the educational project. Guide interpretations are AI-assisted and may contain errors. Check a disputed explanation against the original recording and course materials.</p>
      <a href="${originalRepo}/tree/feb9ca208236f06ef9da52329f71e04a2b3d1610">Educational source repository</a>
    </section>
    <dialog class="story-dialog" aria-labelledby="story-dialog-title"><div class="story-dialog-bar"><h3 id="story-dialog-title"></h3><button class="btn" type="button" autofocus>Close</button></div>
      <figure><img alt=""><figcaption></figcaption></figure>
    </dialog>`;
  workflow(container);
  bindGallery(container);
}

