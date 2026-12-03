export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
export const icon = (name, size = 20) =>
  `<svg class="ico" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><use href="vendor/ui/icons.svg#${name}"></use></svg>`;
const cache = new Map();
export function json(url) {
  if (!cache.has(url))
    cache.set(
      url,
      fetch(url)
        .then((r) => {
          if (!r.ok)
            throw new Error(`Could not load ${url} (HTTP ${r.status}).`);
          return r.json();
        })
        .catch((err) => {
          cache.delete(url);
          throw err;
        }),
    );
  return cache.get(url);
}
export const catalog = () => json("data/library.json");
export const lectures = () => json("data/lectures.json");
export const go = (view, params = {}) => {
  const query = new URLSearchParams(
    Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  );
  return "#" + view + (query.size ? "?" + query : "");
};
export function get(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("pls2." + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function put(key, value) {
  try {
    localStorage.setItem("pls2." + key, JSON.stringify(value));
  } catch {}
}
export const niceDate = (iso) =>
  iso
    ? new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(iso + "T00:00:00Z"))
    : "";
export const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  return s >= 3600
    ? [
        Math.floor(s / 3600),
        String(Math.floor(s / 60) % 60).padStart(2, "0"),
        String(s % 60).padStart(2, "0"),
      ].join(":")
    : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
export const originalRepo =
  "https://github.com/talosivmg/CSCS1240-F26-Study-Guides";
export const heading = (category, title, summary) =>
  `<header class="pagehead"><div class="eyebrow">${esc(category)}</div><h1>${esc(title)}</h1><p>${esc(summary)}</p></header>`;
export const button = (url, text, glyph, cls = "btn") =>
  `<a class="${cls}" href="${esc(url)}">${icon(glyph, 17)} ${esc(text)}</a>`;
export function mark(text, terms) {
  const words = terms.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!words.length) return esc(text);
  const regex = new RegExp(
    "(" +
      words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") +
      ")",
    "gi",
  );
  return String(text)
    .split(regex)
    .map((s, i) => (i % 2 ? "<mark>" + esc(s) + "</mark>" : esc(s)))
    .join("");
}
