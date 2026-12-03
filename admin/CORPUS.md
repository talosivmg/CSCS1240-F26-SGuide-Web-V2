# Educational corpus and synchronization evidence

The build reads Git blobs directly from the educational repository at `feb9ca208236f06ef9da52329f71e04a2b3d1610`. Direct blob reads preserve original bytes on Windows. The 24 comprehensive guides span Sessions 12 through 35. Supplemental editions cover Sessions 13, 14, 15, 16, 17, 18, 22 and 25. Each edition has an original Markdown download and an original PDF.

| Verified corpus measure | Release inventory |
| --- | ---: |
| Markdown/PDF pairs | 32 |
| Physical PDF pages | 1,050 |
| Searchable instructional sections | 1,267 |
| Instructional tables | 421 |
| Fenced listings | 1,535 |
| Python listings | 668 |
| Text, console, shell and C listings | 867 |
| Listings with a literal comment marker | 738 |
| Markdown lecture controls | 3,310 |
| Source timestamp ranges | 943 |
| Controls with a verified physical PDF page | 3,239 |
| Controls retained only in Markdown | 71 |

The other fence languages are `text` (852), `powershell` (10), `pycon` (4) and `c` (1). Historical editor gutters, expected output and observed terminal text retain their original fence language. A hash character can occur in a string or in historical console text. The comment-marker count describes a literal character check.

## How the build identifies passages

1. Enumerate the four authorized directories from a single revision. Pair resources by their explicit session number and edition. A new unrecognized filename, duplicate session/edition resource or missing partner stops the build for review.
2. Render each original guide with a pinned CommonMark parser and table extension. Preserve source ordering and divide at top-level Markdown heading blocks of every heading depth. Each section's searchable text includes complete code, tables and visible prose. Code records preserve the original fenced content, source line, language and preceding explanatory text.
3. Read primary YouTube IDs from comprehensive guides. Supplemental editions inherit the evidenced recording only for their own session. Session 27 also links two earlier videos while discussing an on-screen Discord index. Its primary recording is `vQWCT5ioRFg`. Session 13 references `ysBjBxdMvwU`. Its timestamps target that specific recording.
4. Examine prose, headings, table cells, simple inline time literals and explicitly timed instructional YouTube links. Preserve the source label and range. Exclude fenced code/output, expressions, filenames, source inventory descriptions, recording duration, generic source URL offsets and clock examples. Session 26 explains a change from minutes/seconds to hours/minutes in the membership discussion. The parser follows this boundary and the appendix's return to full hours/minutes/seconds for later material.
5. Match each candidate against text extracted independently from physical PDF pages. Accept a unique physical-page match when the label is unique in the source or surrounding text corroborates it. For labels appearing on multiple pages, require matching context with a clear advantage over other candidates, or a corresponding PDF link annotation plus a matching label. Ambiguous and absent pages remain null. Dates and chronological order do not supply missing timestamp evidence.
6. Render an ordinary direct timestamp link for each verified Markdown control. The workspace can intercept the link to seek its embedded player. A point marker has a null end, and a range has its own source end. Repeated references to the same lecture position stay associated with their individual source passages. Supplemental Session 13 has two explicit classroom run references. The seven other supplemental editions have no verified passage controls.

The extraction is conservative and deterministic. Human review of the Session 25 regression supplements automated corpus-wide checks. The PDF column counts automated page matches, not pages inspected by hand. Controls are counted by source occurrence, including repeated references.

## Regression evidence

On October 28, the Session 25 comprehensive guide discusses operator overloading in the paragraph ending **51:46–53:23**. The corresponding physical PDF page is **15 of 24**. The playback target is **3,106 seconds** in `eU49LGG63rM` and the end is 3,203 seconds. The instructor discussed the desired bracket spelling. The visible driver contains a proposed use while the class still lacks that operation. [Recording at 51:46](https://youtu.be/eU49LGG63rM?t=3106) · [Inspected PDF page crop](evidence/session-25-pdf-page-15.png)

The supplemental Session 13 identity-probe reference at **48:15** occurs on physical pages **3** and **10**. In Session 26 the mixed range **02:14–02:15:10** on page **43** begins at 8,040 seconds and ends at 8,110 seconds. The recall sheet's **03:26–05:54** points back to the opening discussion at 206–354 seconds. The verification script checks all of these distinctions.

## Regenerate and verify

Run these commands from the V2 checkout in an environment with Git and Python 3.10 or newer. The dependency versions are pinned. The source checkout is read-only throughout generation.

```powershell
git clone https://github.com/talosivmg/CSCS1240-F26-Study-Guides.git .cache/source
python -m venv .cache/guide-tools
& .cache/guide-tools/Scripts/python.exe -m pip install -r tools/build-requirements.txt
& .cache/guide-tools/Scripts/python.exe tools/build_library.py
& .cache/guide-tools/Scripts/python.exe tools/verify_library.py
```

Reuse an existing source clone when present. The builder also accepts `--source`, `--revision`, `--out` and `--report-dir`. Before updating the pin, review new directories, changed guide identities, source-specific time notation, sensitive material, media rights and the lecture inventory. Compare regenerated counts and source digests. Source-specific regression fixtures apply to the recorded baseline revision.

The verification script independently compares all 64 download bytes with their Git blobs, all 32 guides' rendered text with a fresh parse, table structure and ordering, 1,535 extracted code bodies and languages, complete searchable text, and every rendered timestamp link against its guide, seconds and available page bounds. A second build in a separate output tree reproduced all 99 generated files byte for byte.

[Per-guide inventory, source hashes and page coverage](corpus-evidence.json) · [Verification results](corpus-verification.json)
