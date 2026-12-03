import { esc, icon, get, put, go } from "./common.js";
import { home } from "./home.js";

const navGroups = [
  [
    "Studio",
    [
      ["home", "Overview", "panels-top-left"],
      ["workspace", "Study workspace", "book-open"],
      ["lectures", "Lecture library", "headphones"],
    ],
  ],
  [
    "Learning tools",
    [
      ["search", "Knowledge explorer", "search"],
      ["code", "Code explorer", "square-terminal"],
      ["lab", "Visual learning lab", "workflow"],
    ],
  ],
  ["Project", [["story", "Behind the guides", "waypoints"]]],
];
const main = document.querySelector("main"),
  rail = document.querySelector("#rail"),
  toggle = document.querySelector("#collapse");
const links = navGroups.flatMap((g) => g[1]);
document.querySelector("#nav").innerHTML = navGroups
  .map(
    ([title, items]) =>
      `<div class="navgroup"><div class="navlabel">${title}</div>${items.map(([view, label, i]) => `<a href="#${view}" data-nav="${view}" aria-label="${label}" title="${label}">${icon(i)}<span>${label}</span></a>`).join("")}</div>`,
  )
  .join("");
toggle.innerHTML = icon("panel-left");
document.querySelector("#search-icon").innerHTML = icon("search", 16);
function navState() {
  toggle.setAttribute(
    "aria-expanded",
    String(
      matchMedia("(max-width: 800px)").matches
        ? document.body.classList.contains("mobile-open")
        : !document.body.classList.contains("collapsed"),
    ),
  );
}
function closeNav() {
  document.body.classList.remove("mobile-open");
  navState();
}
document.body.classList.toggle("collapsed", get("collapsed", false));
navState();
toggle.onclick = () => {
  if (matchMedia("(max-width: 800px)").matches)
    document.body.classList.toggle("mobile-open");
  else put("collapsed", document.body.classList.toggle("collapsed"));
  navState();
};
document.querySelector("#mobile-close").onclick = document.querySelector(
  "#shade",
).onclick = closeNav;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeNav();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    location.hash = "search";
    setTimeout(() => document.querySelector("#query")?.focus(), 80);
  }
});
document.querySelector(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
};
let cleanup,
  generation = 0;
async function route() {
  const gen = ++generation,
    [name = "home", query = ""] = location.hash.slice(1).split("?"),
    view = name || "home",
    params = new URLSearchParams(query);
  cleanup?.();
  cleanup = null;
  closeNav();
  document.body.classList.remove("expanded");
  const label = links.find((l) => l[0] === view)?.[1] || "Page unavailable";
  document.title = label + " · Python Learning Studio";
  document.querySelector("#location").textContent = label;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const host = document.createElement("div");
  host.className = "page " + view;
  main.replaceChildren(host);
  window.scrollTo(0, 0);
  host.innerHTML =
    '<p class="loading" role="status">Opening ' +
    esc(label.toLowerCase()) +
    "…</p>";
  try {
    let dispose;
    if (view === "home") dispose = home(host);
    else if (view === "workspace")
      dispose = await (await import("./workspace.js")).workspace(host, params);
    else if (view === "search" || view === "code" || view === "lectures")
      dispose = await (await import("./explorers.js"))[view](host, params);
    else if (view === "lab")
      dispose = await (await import("./lab.js")).renderLab(host, params);
    else if (view === "story")
      dispose = await (await import("./story.js")).renderStory(host);
    else
      host.innerHTML =
        '<h1>Page unavailable</h1><a href="#home">Return to overview</a>';
    if (typeof dispose === "function") {
      if (gen === generation) cleanup = dispose;
      else dispose();
    }
  } catch (e) {
    if (gen === generation)
      host.innerHTML =
        "<h1>Unable to open " +
        esc(label) +
        '</h1><p role="alert">' +
        esc(e.message) +
        '</p><a href="#home">Return to overview</a>';
    console.error(e);
  }
}
window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => cleanup?.());
window.addEventListener("pageshow", (e) => {
  if (e.persisted) route();
});
route();
