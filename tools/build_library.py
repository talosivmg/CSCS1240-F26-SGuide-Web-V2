"""Regenerate the studio library from a pinned, read-only educational Git tree.

Install tools/build-requirements.txt first. See admin/CORPUS.md for the evidence
rules. This builds public data exclusively from the four guide directories.
"""
import argparse
import hashlib
import json
import re
import subprocess
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from html import escape
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit

import pymupdf
from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REVISION = "feb9ca208236f06ef9da52329f71e04a2b3d1610"
BASE = "https://github.com/talosivmg/CSCS1240-F26-Study-Guides"
DIRECTORIES = {"sessions": "comprehensive", "supplemental": "supplemental"}
VIDEO = re.compile(r"(?:youtu\.be/|youtube\.com/watch\?v=)([A-Za-z0-9_-]{11})")
# Allow minutes:seconds and hours:minutes:seconds, including fractional seconds.
# A slice, suffix of a clock, identifier or filename cannot start a marker.
CLOCK = r"(?:\d{1,2}:[0-5]\d:[0-5]\d|\d{1,3}:[0-5]\d)(?:\.\d{1,3})?"
STAMP = re.compile(
    rf"(?<![\w:./\\\[])(?P<start>{CLOCK})(?:\s*(?:[-–—]|\bto\b|\bthrough\b)\s*"
    rf"(?P<end>{CLOCK}))?(?![\w\]/\\]|:\d|\.\w)"
)
PURE = re.compile(rf"{CLOCK}(?:\s*(?:[-–—]|to|through)\s*{CLOCK})?")
METADATA = re.compile(r"(?:recording and evidence|sources? and (?:evidence|coverage|limits|scope)|"
                      r"recording and coverage|reading the evidence|how to read the evidence|"
                      r"evidence and limits|evidence|source coverage|visual coverage|time notation|source/coverage)[.:]", re.I)
MD = MarkdownIt("commonmark", {"html": False}).enable("table")


def git(source, *args):
    return subprocess.check_output(["git", "-C", str(source), *args])


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n",
                    encoding="utf-8", newline="\n")


def seconds(value):
    total = 0
    for part in value.split(":"):
        total = 60 * total + float(part)
    return int(total) if total.is_integer() else round(total, 3)


def compact(value):
    value = unicodedata.normalize("NFKC", value).casefold()
    return "".join(c for c in value if c.isalnum() or c == ":")


def visible(children):
    return "".join(t.content if t.type in {"text", "code_inline"} else
                   "\n" if t.type in {"softbreak", "hardbreak"} else "" for t in children)


def local_context(text, start, end, limit=260):
    # Keep the whole paragraph for the search-to-timestamp association. A bounded
    # context around a timestamp avoids enormous duplicate strings in tables.
    if len(text) < 1050:
        return text.strip()
    return text[max(0, start-limit):end+limit].strip()


def reverse_prefix(left, right):
    n = 0
    for a, b in zip(left, right):
        if a != b:
            break
        n += 1
    return n


class PdfEvidence:
    def __init__(self, data, markdown):
        self.markdown = markdown
        self.pages = []
        self.compact_pages = []
        self.links = defaultdict(set)
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            for number, page in enumerate(doc, 1):
                page_text = unicodedata.normalize("NFKC", page.get_text())
                self.pages.append(page_text)
                self.compact_pages.append(compact(page_text))
                for link in page.get_links():
                    uri = link.get("uri", "")
                    if (video := VIDEO.search(uri)):
                        qs = parse_qs(urlsplit(uri).query)
                        if match := re.fullmatch(r"(\d+)s?", qs.get("t", [""])[0]):
                            self.links[video[1], int(match[1])].add(number)

    def locate(self, label, paragraph, pos, link_key=None):
        needle = compact(label)
        if not needle:
            return None
        left = compact(paragraph[:pos])[-80:]
        right = compact(paragraph[pos+len(label):])[:80]
        candidates = {}
        clock = STAMP.fullmatch(label)
        if clock:
            pattern = re.escape(clock["start"])
            if clock["end"]:
                pattern += r"\s*(?:[-‐‑–—−]|to|through)\s*" + re.escape(clock["end"])
            # Keep PDF punctuation for numeric boundaries: 02:00, 03:00 must
            # match separately and 02:00 must not match the suffix of 1:02:00.
            pattern = re.compile(r"(?<![\w:])"+pattern+r"(?!\w|:\d|\.\d)", re.I)
            pages = self.pages
        else:
            pattern = re.compile(re.escape(needle))
            pages = self.compact_pages
        for index, page in enumerate(pages, 1):
            if (clock["start"] if clock else needle) not in page:
                continue
            for found in pattern.finditer(page):
                pre = compact(page[max(0, found.start()-160):found.start()])
                post = compact(page[found.end():found.end()+160])
                prefix = reverse_prefix(left[::-1], pre[::-1])
                suffix = reverse_prefix(right, post)
                candidates[index] = max(candidates.get(index, 0), prefix+suffix)
        if link_key and len(links := self.links.get(link_key, set())) == 1:
            page = next(iter(links))
            if page in candidates:
                return page
        if len(candidates) == 1:
            page, support = next(iter(candidates.items()))
            # A lone PDF occurrence of a frequently repeated time may be the
            # wrong passage if a different source occurrence is absent there.
            if support >= 6 or self.markdown.count(label) == 1:
                return page
        if len(candidates) > 1:
            pairs = sorted(candidates.items(), key=lambda pair: -pair[1])
            if pairs[0][1] >= 10 and pairs[0][1] >= pairs[1][1]+6:
                return pairs[0][0]
        return None


@dataclass
class Guide:
    session: int
    edition: str
    video: str
    pdf: PdfEvidence
    counter: int = 0
    hour_minutes: bool = False

    def time(self, value):
        # Session 26 states its two-field convention explicitly on line 27.
        # The short references later in the historical appendix revisit both
        # parts: 26:00 is still minute 26, while 01:21 is hour 1, minute 21.
        if self.hour_minutes and re.fullmatch(r"0[0-3]:[0-5]\d", value):
            return seconds(value+":00")
        return seconds(value)

    def anchor(self, title, text, pos, start, end, key=None):
        self.counter += 1
        return {"id": f"a-{self.counter}", "label": title, "start": start, "end": end,
                "page": self.pdf.locate(title, text, pos, key),
                "context": local_context(text, pos, pos+len(title))}


def is_lecture(match, context, pos, guide):
    """Reject documented false positives before attaching a player control."""
    start, end = match["start"], match["end"]
    if end and guide.time(end) < guide.time(start):
        return False
    before = context[max(0, pos-55):pos].lower()
    after = context[pos+len(match[0]):pos+len(match[0])+58].lower()
    if re.match(r"\s*(?:[ap]\.?m\.?\b|o['’]clock\b)", after):
        return False
    if re.search(r"(?:duration(?: of| is| was)?|lasts?|runs (?:for|to)|"
                 r"export reports|video stream ends at|media probe gives)\s*[:=]?\s*$", before):
        return False
    if re.search(r"(?:last caption.{0,80}ends at|maximum cue end of)\s*$",
                 context[max(0, pos-95):pos], re.I):
        return False
    if context.startswith("The existing transcript and original capture set were reused"):
        return False
    if re.search(r"(?:whole.minute|minute targets|all \d+ original PNGs decode|"
                 r"video (?:stream )?duration|nominal cue end|last cue (?:ends?|starts?))", context, re.I):
        return False
    if METADATA.match(context) or (pos < 500 and
        re.search(r"(?:saved|local|archived) (?:english |video |media )?(?:auto-caption|probe|transcript)", context[:pos], re.I)
        and re.search(r"duration|caption|probe|transcript", before, re.I)):
        return False
    if guide.session == 14 and start.count(":") == 1 and re.search(
        r"clock face|24-hour notation|a\.m\. start|clocks\. At|since our 9|one complete group of 12",
        context, re.I
    ):
        return False
    if guide.edition == "supplemental":
        # These practice editions generally lack lecture markers. Only positive
        # evidence of a classroom recording supports a timestamp.
        return bool(re.search(r"(?:\d:\d\d) run\b|run in the source|classroom.*(?:screen|run)", context, re.I))
    return True


def timed_link(url, video):
    if not (m := VIDEO.search(url)) or m[1] != video:
        return None
    value = parse_qs(urlsplit(url).query).get("t", [""])[0]
    return int(m[1]) if (m := re.fullmatch(r"(\d+)s?", value)) else None


def annotate(inline, guide):
    # Decorate visible tokens only. Numeric strings in code fences, filenames,
    # slice expressions and external URL destinations never enter the scanner.
    children = inline.children or []
    paragraph = visible(children)
    offsets = []
    offset = 0
    for t in children:
        offsets.append(offset)
        offset += len(visible([t]))
    anchors = []
    inside_link = False
    covered = -1
    for i, t in enumerate(children):
        pos = offsets[i]
        if t.type == "link_open":
            inside_link = True
            close = next(j for j in range(i+1, len(children)) if children[j].type == "link_close")
            label = visible(children[i+1:close])
            time = timed_link(t.attrGet("href") or "", guide.video)
            source_citation = re.search(r"^(?:https?://|original recording|supplied (?:link|recording)|"
                                        r"class recording|joes?ta\b|CSCS1240F26\b|recording:|"
                                        r"session \d+ on youtube)", label, re.I)
            if time is not None and label and not source_citation and not METADATA.match(paragraph):
                # Explicit primary recording URLs are authoritative, including
                # links whose descriptive anchor text is not itself a clock.
                match = STAMP.search(label)
                end = seconds(match["end"]) if match and match["end"] and seconds(match["start"]) == time else None
                item = guide.anchor(label, paragraph, pos, time, end, (guide.video, time))
                anchors.append(item)
                t.attrSet("data-anchor", item["id"])
                t.attrSet("id", item["id"])
            continue
        if t.type == "link_close":
            inside_link = False
            continue
        if inside_link or t.type not in {"text", "code_inline"}:
            continue
        if t.type == "code_inline" and not PURE.fullmatch(t.content.strip()):
            continue
        pieces = []
        last = 0
        for match in STAMP.finditer(paragraph, pos, min(len(paragraph), pos+len(t.content)+35)):
            if match.start() < covered or match.start() >= pos+len(t.content):
                continue
            if not is_lecture(match, paragraph, match.start(), guide):
                continue
            start, end = guide.time(match["start"]), guide.time(match["end"]) if match["end"] else None
            item = guide.anchor(match[0], paragraph, match.start(), start, end)
            anchors.append(item)
            j, k = match.start()-pos, min(len(t.content), match.end()-pos)
            pieces.append(escape(t.content[last:j]))
            href = f"https://youtu.be/{guide.video}?t={int(start)}"
            pieces.append(f'<a id="{item["id"]}" data-anchor="{item["id"]}" '
                          f'href="{href}">{escape(t.content[j:k])}</a>')
            last = k
            covered = match.end()
        if pieces:
            pieces.append(escape(t.content[last:]))
            content = "".join(pieces)
            t.type = "html_inline"
            t.content = "<code>"+content+"</code>" if t.tag == "code" else content
    return anchors


def sections(tokens):
    chunk = []
    for token in tokens:
        if token.type == "heading_open" and token.level == 0 and chunk:
            yield chunk
            chunk = []
        chunk.append(token)
    if chunk:
        yield chunk


def render_document(raw, guide, guide_id, index):
    tokens = MD.parse(raw)
    details = []
    languages = Counter()
    comments = 0
    tables = sum(t.type == "table_open" for t in tokens)
    for n, chunk in enumerate(sections(tokens), 1):
        level = int(chunk[0].tag[1:]) if chunk[0].type == "heading_open" else 1
        title = visible(chunk[1].children) if chunk[0].type == "heading_open" else "Opening notes"
        if guide.session == 26 and guide.edition == "comprehensive":
            if title.startswith("Does the list have a banana?"):
                guide.hour_minutes = True
            if title.startswith("Appendix B"):
                # The recall sheet explicitly returns to the opening's MM:SS
                # and uses full H:MM:SS for later material.
                guide.hour_minutes = False
        sec_id = f"sec-{n}"
        codes, anchors, blocks = [], [], []
        previous = title
        for t in chunk:
            if t.type == "inline":
                previous = visible(t.children)
                blocks.append(previous)
                anchors.extend(annotate(t, guide))
            elif t.type in {"fence", "code_block"}:
                language = t.info.strip() or "text"
                languages[language] += 1
                code_id = f"code-{sum(languages.values())}"
                codes.append({"id": code_id, "source": t.content, "language": language,
                              "label": previous[:220], "line": t.map[0]+2})
                comments += int(any("#" in line for line in t.content.splitlines()))
                blocks.append(t.content)
        html = MD.renderer.render(chunk, MD.options, {})
        text = "\n\n".join(blocks)
        details.append({"id": sec_id, "title": title, "level": level,
                        "html": html, "anchors": anchors, "codes": codes})
        index.append({"guide": guide_id, "section": sec_id, "title": title, "text": text})
    return details, tables, languages, comments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT/".cache/source")
    parser.add_argument("--revision", default=DEFAULT_REVISION)
    parser.add_argument("--out", type=Path, default=ROOT/"docs")
    parser.add_argument("--report-dir", type=Path, default=ROOT/"admin")
    args = parser.parse_args()
    sha = git(args.source, "rev-parse", "--verify", args.revision+"^{commit}").decode().strip()
    tree = git(args.source, "ls-tree", "-rz", "--name-only", sha).decode().split("\0")
    resources = defaultdict(dict)
    for path in filter(None, tree):
        folder = path.partition("/")[0]
        for directory, edition in DIRECTORIES.items():
            for fmt in ("md", "pdf"):
                if folder == f"{directory} {fmt}" and path.endswith("."+fmt):
                    match = re.search(r"(?:^|/)Session_(\d+)_", path, re.I)
                    if not match:
                        raise ValueError(f"New guide filename needs review: {path}")
                    key = int(match[1]), edition
                    if fmt in resources[key]:
                        raise ValueError(f"Duplicate resource requires disambiguation: {key}, {path}")
                    resources[key][fmt] = path

    index, guides, evidence = [], [], []
    languages, totals, videos = Counter(), Counter(), {}
    for (session, edition), files in sorted(resources.items()):
        if set(files) != {"md", "pdf"}:
            raise ValueError(f"Missing paired resource: {files}")
        gid = f"s{session}-{edition}"
        downloaded = {}
        resource_info = {}
        for fmt, path in files.items():
            blob = git(args.source, "cat-file", "blob", sha+":"+path)
            local = "originals/"+gid+"."+fmt
            output = args.out/local
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(blob)
            downloaded[fmt] = blob
            resource_info[fmt] = {"path": path, "local": local, "bytes": len(blob),
                                  "sha256": hashlib.sha256(blob).hexdigest()}
        raw = downloaded["md"].decode("utf-8-sig")
        ids = list(dict.fromkeys(VIDEO.findall(raw)))
        if edition == "comprehensive":
            if not ids:
                raise ValueError(f"No explicit primary recording for {gid}")
            if len(ids) > 1 and not (session == 27 and ids[0] == "vQWCT5ioRFg" and
                                     set(ids[1:]) == {"Kku2qmwU-Uk","Mn4XZ43JmJ4"}):
                raise ValueError(f"Multiple recording IDs need review in {gid}: {ids}")
            videos[session] = ids[0]
        if ids and ids[0] != videos[session]:
            raise ValueError(f"Edition has conflicting recording in {gid}")
        doc = Guide(session, edition, videos[session], PdfEvidence(downloaded["pdf"], raw))
        content, table_count, langs, comments = render_document(raw, doc, gid, index)
        anchors = [a for s in content for a in s["anchors"]]
        metrics = {"sections": len(content), "listings": sum(langs.values()), "tables": table_count,
                   "pdfPages": len(doc.pdf.pages), "anchors": len(anchors),
                   "pdfAnchors": sum(a["page"] is not None for a in anchors),
                   "ranges": sum(a["end"] is not None for a in anchors),
                   "listingsWithCommentMarkers": comments}
        totals.update(metrics)
        languages.update(langs)
        entry = {"id": gid, "session": session, "edition": edition, "title": content[0]["title"],
                 "video": doc.video, "pages": metrics["pdfPages"], "sections": len(content),
                 "codeCount": metrics["listings"], "md": resource_info["md"]["local"],
                 "pdf": resource_info["pdf"]["local"], "detail": "data/guides/"+gid+".json",
                 "mdSource": BASE+"/blob/"+sha+"/"+quote(files["md"]),
                 "pdfSource": BASE+"/blob/"+sha+"/"+quote(files["pdf"])}
        dump(args.out/entry["detail"], {"sections": content})
        guides.append(entry)
        evidence.append({"id": gid, "video": doc.video, "citedVideoIds": ids, "resources": resource_info,
                         "languages": langs, **metrics})
    counts = {**totals, "guides": len(guides), "comprehensive": sum(g["edition"]=="comprehensive" for g in guides),
              "supplemental": sum(g["edition"]=="supplemental" for g in guides), "python": languages["python"]}
    dump(args.out/"data/library.json", {"revision": sha, "counts": counts, "guides": guides})
    dump(args.out/"data/search.json", index)
    dump(args.report_dir/"corpus-evidence.json", {"revision": sha, "counts": counts, "languages": languages,
                                                "guides": evidence})
    print(json.dumps(counts))


if __name__ == "__main__":
    main()
