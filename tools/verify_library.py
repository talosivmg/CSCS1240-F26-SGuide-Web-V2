"""Audit generated reading text, exact code, original bytes, and time controls."""
import json
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

from build_library import DEFAULT_REVISION, MD, ROOT, Guide, annotate, git, visible


class Reader(HTMLParser):
    def __init__(self, markup):
        super().__init__(convert_charrefs=True)
        self.text = []
        self.ids = []
        self.controls = {}
        self.structure = Counter()
        self.feed(markup)
        self.close()

    def handle_data(self, data):
        self.text.append(data)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.structure[tag] += 1
        if key := attrs.get("id"):
            self.ids.append(key)
        if cue := attrs.get("data-anchor"):
            assert cue == attrs["id"] and tag == "a"
            self.controls[cue] = attrs["href"]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def anchor_cases(corpus):
    def find(gid, phrase, label):
        cues = [(s, a) for s in corpus[gid] for a in s["anchors"]
                if a["label"] == label and phrase in a["context"]]
        assert cues, (gid, phrase, label)
        return cues[0]

    section, cue = find("s25-comprehensive", "operator overloading", "51:46–53:23")
    assert (cue["start"], cue["end"], cue["page"]) == (3106, 3203, 15)
    assert "does not support that operation" in cue["context"]
    assert "https://youtu.be/eU49LGG63rM?t=3106" in section["html"]
    _, short = find("s26-comprehensive", "no next node", "01:41")
    assert short["start"] == 6060
    _, mixed = find("s26-comprehensive", "guide-added comments", "02:14–02:15:10")
    assert (mixed["start"], mixed["end"]) == (8040, 8110)
    _, opening = find("s26-comprehensive", "right end", "03:26–05:54")
    assert (opening["start"], opening["end"]) == (206, 354)
    review = [(a["start"], a["page"]) for s in corpus["s13-supplemental"] for a in s["anchors"]]
    assert review == [(2895, 3), (2895, 10)]
    assert all(not s["anchors"] for s in corpus["s14-supplemental"])
    for s in corpus["s13-comprehensive"]:
        assert all(a["label"] != "6:24" for a in s["anchors"])
    for s in corpus["s14-comprehensive"]:
        assert all(not (a["label"] in {"14:00","23:59","00:00"} and "clock" in a["context"].lower())
                   for a in s["anchors"])
    return {"session25": {"section": section["id"], **cue}, "session13Supplement": review,
            "session26MixedNotation": {"label": mixed["label"], "start": mixed["start"],
                                       "end": mixed["end"], "page": mixed["page"]}}


def negative_cases():
    # None of these should reach page matching. Fixture labels are generated
    # for this audit and are never added to the study guides.
    guide = Guide(14, "comprehensive", "QzEXMGvlFf4", None)
    cases = [
        "The saved file has a 6:24 AM last-write time.",
        "The video lasts 2:03:20.",
        "The clock face reads 14:00.",
        "The recording and evidence appear in `clip_00:03:50.png`.",
        "Try `fruit[1:50]` and `schedule = {1:30}`.",
        "The meeting was on 10/28/2026.",
        "Source coverage. The last cue ends at 2:04:10.",
        "Time notation. The label 01:21 means one hour and 21 minutes.",
        "The 23:00–12:40 range is backwards.",
    ]
    for case in cases:
        token = next(t for t in MD.parse(case) if t.type == "inline")
        assert not annotate(token, guide), case
    return len(cases)


def main():
    site = ROOT/"docs"
    catalog = read(site/"data/library.json")
    revision = catalog["revision"]
    source = ROOT/".cache/source"
    evidence = read(ROOT/"admin/corpus-evidence.json")
    index = read(site/"data/search.json")
    rows = {(r["guide"],r["section"]): r for r in index}
    assert len(rows) == len(index)
    corpus = {}
    totals = Counter()
    for guide, entry in zip(catalog["guides"], evidence["guides"], strict=True):
        assert guide["id"] == entry["id"]
        for fmt in ("md","pdf"):
            res = entry["resources"][fmt]
            assert (site/guide[fmt]).read_bytes() == git(source,"cat-file","blob",revision+":"+res["path"])
            totals["originalByteComparisons"] += 1
        raw = (site/guide["md"]).read_text(encoding="utf-8-sig")
        sections = read(site/guide["detail"])["sections"]
        corpus[guide["id"]] = sections
        baseline = MD.parse(raw)
        expected_text = Reader(MD.renderer.render(baseline,MD.options,{}))
        html = Reader("".join(s["html"] for s in sections))
        assert "".join(html.text) == "".join(expected_text.text), guide["id"]
        for tag in ("table","th","td","tr","pre","code","ul","ol","h1","h2","h3","h4","h5","h6"):
            assert html.structure[tag] == expected_text.structure[tag], (guide["id"],tag)
        assert len(html.ids) == len(set(html.ids))
        totals["fullDocumentTextComparisons"] += 1
        totals["tables"] += html.structure["table"]
        original_code = [(t.content, t.info.strip() or "text") for t in baseline if t.type=="fence"]
        exported_code = [(c["source"], c["language"]) for s in sections for c in s["codes"]]
        assert exported_code == original_code
        totals["exactCodeComparisons"] += len(original_code)
        expected_index = [visible(t.children) if t.type=="inline" else t.content
                          for t in baseline if t.type in {"inline","fence","code_block"}]
        actual_index = "\n\n".join(rows[(guide["id"],s["id"])]["text"] for s in sections)
        assert actual_index == "\n\n".join(expected_index)
        totals["indexedSections"] += len(sections)
        for s in sections:
            for a in s["anchors"]:
                assert a["start"] >= 0 and (a["end"] is None or a["end"] >= a["start"])
                assert a["page"] is None or 1 <= a["page"] <= guide["pages"]
                href = html.controls[a["id"]]
                assert guide["video"] in href and f"t={int(a['start'])}" in href
                totals["renderedSeekControls"] += 1
                totals["mappedPdfControls"] += int(a["page"] is not None)
    totals["excludedFalsePositiveFixtures"] = negative_cases()
    report = {"revision": revision, "checks": totals}
    if revision == DEFAULT_REVISION:
        report["verifiedCases"] = anchor_cases(corpus)
        assert len(index)==1267 and totals["exactCodeComparisons"]==1535 and totals["tables"]==421
    path = ROOT/"admin/corpus-verification.json"
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8", newline="\n")
    print(json.dumps(totals))


if __name__=="__main__":
    main()
