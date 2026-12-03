# WO-004 release and Planning 01 handoff

**Python Learning Studio · v2.0.0 · December 2, 2026 (New York)**

[Public website](https://talosivmg.github.io/CSCS1240-F26-SGuide-Web-V2/) · [Release and exact commit](https://github.com/talosivmg/CSCS1240-F26-SGuide-Web-V2/releases/tag/v2.0.0) · [Feature inventory](../README.md) · [Operating and recovery instructions](OPERATIONS.md)

Developer 02 completed the WO-004 implementation, technical evaluation and public deployment. Planning 01 can compare V2 with the preserved V1 release. The authorized public application tree is `a2ac155c40b4ac9e6c3099acfe1b6be4571d3525`. The complete serving tree was present in remotely verified checkpoint `8cfab4ba94e534286f972a0b6f66357dfa10421d`. The final release commit adds administrative evidence. Its full SHA is recorded in the GitHub release notes and is recoverable from the annotated tag.

The final combined public playback run passed the three-session suite, including the Session 25 search-to-lecture regression, with zero uncaught page exceptions. [Final public synchronization evidence](public-release-sync.json) · [Behavior and reproduction](lecture-sync-verification.md)

## What was verified

| Check | Result and supporting record |
| --- | --- |
| Source coverage and reproducibility | 32 guide pairs, 64 exact Git blobs, 1,267 sections, 421 tables and 1,535 fence bodies. A second build reproduced all 99 generated files byte for byte. [Corpus evidence](CORPUS.md) |
| Recording identity and completeness | All 36 supplied entries retained chronologically, including the bonus and recordings without guides. YouTube watch metadata and oEmbed resolved all supplied IDs and the alternate Session 13 ID. The 8 previously unresolved topic descriptions have attributed evidence. [Lecture inventory](lecture-mapping.md) |
| Timestamp extraction | 3,310 source controls, including 943 ranges. Nine false-positive fixtures pass. Source-specific hour/minute notation and fractional-second cues have regression coverage. [Extraction report](corpus-verification.json) |
| PDF associations | 3,239 controls have verified physical pages. The remaining 71 offer Markdown seeking. PDF.js renders the original files, page controls seek the same player, and auto-follow can navigate to the mapped page. PDF associations are computed for the full corpus, with representative visual and browser verification. [Per-guide evidence](corpus-evidence.json) |
| Session 25 regression | The October 28 search for **operator overloading** opens the 51:46–53:23 passage on PDF page 15 and seeks `eU49LGG63rM` to 3,106 seconds. Actual playback advanced past 3,106 seconds and returning restored the query and session filter. [Public search test](public-search-sync-qa.json) · [Inspected page](evidence/session-25-pdf-page-15.png) |
| Reverse synchronization | Real player seeks updated Markdown passages and PDF pages. Auto-follow scrolled, highlight-only retained the reading offset, independent reading permitted explicit return, and pause/resume and paused seeks were exercised. Comprehensive and supplemental editions were tested. [Local full run](live-sync-qa.json) · [Public S25 modes and PDF](public-live-sync-qa.json) · [Public S14](public-session14-sync-qa.json) · [Public S13 supplement](public-supplemental-sync-qa.json) |
| Python and lab | Twelve public checks passed. CPython 3.13.2 executed in a worker, the Session 19 `StringIO` example produced its original two-line output, and cancellation, an eight-second limit, reset, temporary files, references and three simulations were tested. [Public evidence](runtime-public-qa.json) · [Runtime details](python-and-lab.md) |
| Interface and accessibility | All seven routes fit at 320, 375, 768, 1024 and 1440 CSS pixels. Keyboard navigation, reader-position restoration, exact syntax, highlighted previews, related concepts and opening PDF page 15 passed. The recorded axe-core WCAG A/AA checks returned zero violations on the seven tested views. [Public browser evidence](studio-public-qa.json) |
| Deployment and loading | All 167 public assets matched the Git object bytes. The representative public run loaded 12 initial resources totaling 97,879 encoded body bytes. Video, the search corpus, PDF.js and Python remained on demand. The observed response headers supplied a ten-minute cache lifetime. [Public files and headers](public-integrity.json) |
| Protected resources | The original library HEAD and V1 release tag were re-read. The V1 site and all four original guide directories returned HTTP 200. Git write and Pages administration used the independent V2 repository. [Read-only verification](protected-resources.json) |
| Production story | All 12 production resources were reviewed. The public gallery uses two reviewed educational subjects. Account details, private utilization figures and franchise artwork were omitted. [Provenance](production-provenance.md) · [Story QA](production-story-qa.json) |

## Decisions and limits

- The supplied September 21 destination is labeled CSCS1200F26 16. Keep it in the owner inventory and use `ysBjBxdMvwU`, explicitly linked from the Session 13 guide, for synchronized reading.
- Physical PDF matches require adequate evidence. Seven supplements have no source-supported timestamp. The studio shows gaps and offers direct source access.
- YouTube intermittently returned HTML5 playback error 5. The public S25 search and S13 supplemental tests include successful retries. An earlier public multi-session run stopped during a long Session 14 seek, although its Session 25 checks passed. A separate public Session 14 run confirmed playback and reverse navigation at another verified interval. [Adapter recovery test](seek-recovery-public-qa.json)
- The three Studio-authored labs show simulated state. The code explorer executes real Python. Desktop GUI stacks, local project modules, student files and native subprocesses can require the original environment.
- The external animation pilot remains deferred until the owner identifies and authorizes its exact source. The existing lab supports embedded, expanded and standalone use. No comparison verdict is part of WO-004.
