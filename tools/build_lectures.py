"""Build the public lecture inventory. Run from the repository root.

python tools/build_lectures.py --refresh  # recheck official YouTube metadata
python tools/build_lectures.py            # deterministic build from saved evidence
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlencode


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".cache/source"
SPEC = ROOT / "admin/WO-004.md"
EVIDENCE = ROOT / "admin/lecture-provider-evidence.json"
TARGET = ROOT / "docs/data/lectures.json"
AUDIT = ROOT / "admin/lecture-mapping.md"
YOUTUBE = "https://www.youtube.com"
ROW = re.compile(r"^\| (\d\d)/(\d\d) \| (https://youtu\.be/([\w-]{11})) \| ([^|]+?) \|$", re.M)
ID = re.compile(r"(?:https?://(?:www\.)?youtube\.com/watch\?v=|https?://youtu\.be/)([\w-]{11})")
SESSION = re.compile(r"CSCS1240F26[ _-]+(?:Session\s+)?(\d+)", re.I)
OTHER_COURSE_RECORDING = "clEdDvUobVc"
CORRECT_RECORDING = "ysBjBxdMvwU"

# Editors reviewed the cover/contents of each directly linked comprehensive guide.
GUIDE_TOPICS = {
    28: "Bits, trust and program interfaces",
    29: "Kivy interfaces, bitwise operations and bounding π",
    31: "Base64, Kivy and UTF-8",
    33: "Object identity, bytes and floating-point precision",
    34: "Object identity and the eight-byte puzzle",
    35: "Object identity, binary floats and square roots",
}
# These two topics have no guide. Human review of public player storyboard
# frames establishes the activities visible at these positions (elapsed seconds).
FRAME_TOPICS = {
    "6HJWl_-qxfo": ("Python scripting exercises in the editor and terminal", [600, 1200, 3000, 3600]),
    "6u0q14eh5qU": ("Project demonstrations and Python challenge submission feedback", [600, 1800, 3000, 3600]),
}


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_url(url):
    # Public metadata only. curl uses the host TLS stack on Windows.
    answer = subprocess.check_output([
        "curl", "--silent", "--show-error", "--location", "--fail", "--max-time", "19",
        "--retry", "2", "--compressed", "--write-out", "\n%{http_code}", url,
    ])
    body, status = answer.rsplit(b"\n", 1)
    return int(status), body.decode("utf-8")

def probe(video_id):
    watch = f"{YOUTUBE}/watch?v={video_id}"
    page_status, page = read_url(watch)
    match = re.search(r"(?:var )?ytInitialPlayerResponse\s*=\s*", page)
    if not match:
        raise ValueError(f"Missing official player metadata for {video_id}")
    player, _ = json.JSONDecoder().raw_decode(page, match.end())
    status = player["playabilityStatus"]
    details = player["videoDetails"]
    metadata = player["microformat"]["playerMicroformatRenderer"]
    embed_status, body = read_url(f"{YOUTUBE}/oembed?" + urlencode({"url": watch, "format": "json"}))
    embed = json.loads(body)
    if details["videoId"] != video_id or f"/embed/{video_id}" not in embed["html"]:
        raise ValueError(f"Provider identity mismatch for {video_id}")
    if embed["title"] != details["title"]:
        raise ValueError(f"oEmbed title mismatch for {video_id}")
    return video_id, {
        "title": details["title"],
        "publisher": details["author"],
        "publishDate": metadata["publishDate"],
        "uploadDate": metadata.get("uploadDate"),
        "seconds": int(details["lengthSeconds"]),
        "playabilityStatus": status["status"],
        "playableInEmbed": status.get("playableInEmbed"),
        "watchHTTP": page_status,
        "oEmbedHTTP": embed_status,
        "description": details.get("shortDescription", "")[:200] if video_id in FRAME_TOPICS else None,
    }


def map_guides():
    guides = {}
    for path in sorted((SOURCE / "sessions md").glob("Session_*.md")):
        text = path.read_text(encoding="utf-8-sig")
        session = int(path.name.split("_")[1])
        # Each pinned guide's first recording link was reviewed, including S27,
        # whose later links cite earlier sessions as cross-references.
        video = ID.search(text)
        if not video:
            raise ValueError(f"Missing recording URL in {path.name}")
        line = text.count("\n", 0, video.start()) + 1
        guides[video.group(1)] = (session, path, line)
    return guides


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    rows = ROW.findall(SPEC.read_text(encoding="utf-8-sig"))
    if len(rows) != 36 or len({row[3] for row in rows}) != 36:
        raise ValueError("Expected 36 distinct owner-supplied recording entries")
    guides = map_guides()
    ids = sorted({row[3] for row in rows} | guides.keys())
    if args.refresh:
        with ThreadPoolExecutor(max_workers=4) as pool:
            providers = dict(pool.map(probe, ids))
        checked = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
        write_json(EVIDENCE, {"checkedUTC": checked, "videos": providers})
    evidence = json.loads(EVIDENCE.read_text(encoding="utf-8"))
    providers = evidence["videos"]
    source_commit = subprocess.check_output(["git", "-C", str(SOURCE), "rev-parse", "HEAD"], text=True).strip()
    inventory = []
    report = [
        "# Lecture mapping and verification", "",
        f"Educational source commit: \x60{source_commit}\x60. YouTube metadata checked {evidence['checkedUTC']}.",
        "", "All dates in the owner inventory are retained. The check joins explicit guide links to video IDs, then compares the provider's course/session title, publish date, playback status and oEmbed response. Four recordings were published after the owner-supplied class date (September 9, September 14, November 5 and November 10). The other 32 publication dates agree with the supplied dates. The playback flag describes the provider response to this check. Individual browsers and networks can still decline an embed.",
        "", "| Owner date | Supplied recording | Provider title | Publish date | Guide session | Topic and evidence |",
        "|---|---|---|---|---|---|",
    ]
    for month, day, url, video_id, supplied in rows:
        date = f"2026-{month}-{day}"
        p = providers[video_id]
        session_match = SESSION.fullmatch(p["title"].strip())
        session = int(session_match[1]) if session_match else None
        guide = guides.get(video_id)
        if guide and guide[0] != session:
            raise ValueError(f"Review guide/provider session disagreement on {video_id}")
        row = {
            "id": video_id, "date": date, "topic": supplied, "session": session, "bonus": date == "2026-09-07",
            "url": url, "suppliedTopic": supplied, "topicSource": "Owner inventory",
            "providerTitle": p["title"], "publisher": p["publisher"],
            "providerDate": p["publishDate"][:10], "duration": p["seconds"],
            "providerStatus": p["playabilityStatus"], "playableInEmbed": p["playableInEmbed"],
            "guideSession": guide[0] if guide else None, "guideVideoId": video_id if guide else None,
        }
        if guide:
            row["guidePath"] = guide[1].relative_to(SOURCE).as_posix()
            row["guideLine"] = guide[2]
        if row["providerDate"] != date:
            row["dateNote"] = f"Owner class date {date}; YouTube publication {row['providerDate']}."
        if supplied == "Unresolved":
            if guide and session in GUIDE_TOPICS:
                row["topic"] = GUIDE_TOPICS[session]
                row["topicSource"] = f"Session {session} comprehensive guide"
            elif video_id in FRAME_TOPICS:
                row["topic"], row["frameSeconds"] = FRAME_TOPICS[video_id]
                row["topicSource"] = "Reviewed recording preview frames"
        if video_id == OTHER_COURSE_RECORDING:
            assert providers[CORRECT_RECORDING]["title"].strip() == "CSCS1240F26 13"
            assert guides[CORRECT_RECORDING][0] == 13
            row.update({
                "alternateGuideVideoId": CORRECT_RECORDING, "alternateGuideSession": 13,
                "note": "The supplied recording is labeled CSCS1200F26 16 on YouTube. The Session 13 study guide links a different recording published on the same date.",
            })
        inventory.append(row)
        topic = row["suppliedTopic"] + " (owner)" if supplied != "Unresolved" else f"{row['topic']} ({row['topicSource']})"
        if "frameSeconds" in row:
            topic += " · checked " + ", ".join(f"[{sec//60}:00]({url}?t={sec})" for sec in row["frameSeconds"])
        report.append(f"| {date} | [{video_id}]({url}) | {p['title']} | {p['publishDate'][:10]} | {row['guideSession'] or '—'} | {topic} |")
    assert inventory == sorted(inventory, key=lambda r: r["date"])
    write_json(TARGET, inventory)
    report += [
        "", "## September 21 source conflict", "",
        f"The supplied [September 21 recording](https://youtu.be/{OTHER_COURSE_RECORDING}) belongs to a differently labeled course. The guide links [CSCS1240F26 13](https://youtu.be/{CORRECT_RECORDING}), which YouTube also dates September 21. The studio retains the supplied recording in the chronological owner inventory and uses the guide’s recording for synchronized reading.",
        "", "## Topics without a supplied description", "",
        "Six descriptions come from comprehensive guides with matching video IDs. The September 2 and November 30 descriptions use only activities visibly present in official YouTube preview frames. Neither recording has a matching guide. Frame checks support limited topic descriptions and do not establish everything taught during the recording.",
        "", "## Reproduction", "",
        "Run \x60python tools/build_lectures.py\x60 to reproduce the catalog from saved provider evidence. Use \x60--refresh\x60 to request fresh official watch and oEmbed metadata, then review the resulting diff and any changed provider status, date, title, or topic. The eight originally unresolved values remain in \x60suppliedTopic\x60. Play or seek the time links in this report to recheck the frame-reviewed topics.",
    ]
    AUDIT.write_text("\n".join(report) + "\n", encoding="utf-8")
    print(f"Wrote {len(inventory)} supplied recordings; checked {len(providers)} YouTube identities.")


if __name__ == "__main__":
    main()

