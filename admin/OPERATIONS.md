# Operating Python Learning Studio

## Git administration

Operate in the independent V2 checkout on `main`. Only `origin` for this project is writable. The intended remote is `https://github.com/talosivmg/CSCS1240-F26-SGuide-Web-V2.git`. The owner authorized the educational library and Version 1 as read-only references. The full work order, including the recording table, is preserved in [WO-004.md](WO-004.md).

Before a change, inspect `git status --short --branch`, `git remote -v` and `git ls-remote origin refs/heads/main`. Use the machine's Git credential manager or authenticated GitHub CLI. Credentials belong outside repository files. V2's first remotely verified checkpoint is `18544d58a20b230a1989dbdf30da1456aa26fd85`. Its first complete publicly verified application checkpoint is `f86654c79f05ae67e223afab85f1578c77caf824`.

## Static application

Serve the checked-in `docs` directory over HTTP. Opening a file directly cannot load the ES modules and data files.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open `http://127.0.0.1:8000/`. Deployment needs no npm install, compilation, database, API key or user sign-in.

| Component | Implementation |
| --- | --- |
| Shell, overview and routes | `docs/index.html`, `app.js`, `home.js`, `common.js` and the studio styles. Relative assets and hash routes support GitHub project Pages and shareable links. |
| Corpus | `data/library.json` describes each guide, source and edition. `data/search.json` contains complete section text. Per-guide JSON holds rendered sections, source listings, cues, seconds, body context and verified PDF page numbers. `originals/` preserves the exact Git blob bytes. |
| Discovery and reading | `explorers.js` implements search, lectures and code listings. `workspace.js` coordinates one active guide, the reader position, format and player. Students' view preferences, reading positions and search terms stay in browser local storage under `pls2.` keys. Clear this site's browser storage to reset them. |
| Lecture | `lecture-player.js` loads YouTube's iframe API on the first playback or seek request. It uses the privacy-enhanced player host, polls the actual player while loaded, supports native seek/pause, and destroys the player on route change. YouTube handles playback and may return an embedding or decoding error. Retry or use the timestamped original link. |
| PDF | `pdf-reader.js` lazy-loads self-hosted Mozilla PDF.js 5.6.205 and its worker, renders one original page, provides a text alternative, and uses verified page-level controls. Unique matching text runs can receive inline overlays. Original PDFs remain byte-identical. |
| Python and lab | `python.js` and `python-worker.js` load a pinned Pyodide distribution only on Run. `lab.js` and `lab.html` supply three original simulations and their standalone/embedded entry points. |
| Story | `story.js` and `media/story/` contain the interactive production workflow and the two reviewed gallery subjects. |
| Delivery and caching | The application memoizes fetched JSON during the tab session. The browser caches static assets under GitHub Pages response headers. The public release check records MIME types, cache headers and representative homepage transfer cost. |

## Development and regeneration

1. Follow [the corpus runbook](CORPUS.md) for pinned Python dependencies, source pin review, index generation, download verification and deterministic rebuilds. The indexed baseline spans Sessions 12–35. Reconcile new sessions and the homepage's displayed inventory before publishing an expanded corpus.
2. Run `python tools/build_lectures.py` to use saved metadata, or add `--refresh` to collect new provider evidence. Review changed identities, publish dates and topic sources. [Lecture reconciliation](lecture-mapping.md)
3. Regenerate approved gallery images with `tools/build_story.py` using Pillow and Poppler. Review content and rights before expanding the gallery. [Production provenance](production-provenance.md)
4. Use `tools/fetch_pyodide.py` to restore the pinned runner. The runtime notes cover libraries, file behavior, cancellation and exact test commands. [Python and lab runbook](python-and-lab.md)
5. UI fonts are DM Sans and Bricolage Grotesque under SIL OFL. Lucide icons carry their included license. Restore them with `python tools/vendor_ui.py` and review the diff before committing. PDF.js is Apache-2.0. Restore its matching `build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, `standard_fonts/`, `wasm/`, `iccs/` and license from `pdfjs-dist@5.6.205`. Third-party notices are alongside the assets. The checked-in files define the release versions.

## Technical evaluation

Use Chrome and Playwright for browser checks. Install Playwright in a local QA environment, make it resolvable through Node, and provide a Chrome installation. Set `CHROMIUM_PATH` for the learning-tools test if Playwright's browser is unavailable. Get axe-core 4.10.3 from its official npm distribution and set `AXE_JS` to its `axe.min.js` file for the accessibility checks. The following commands run from the repository root. Test output paths below are examples for a fresh evaluation.

```sh
node tools/check_studio.cjs http://127.0.0.1:8000/ admin/studio-local-qa.json
node tools/test_learning_tools.cjs
node tools/check_live_sync.cjs http://127.0.0.1:8000/ admin/live-sync-qa.json
```

The studio check exercises normal routes at 320, 375, 768, 1024 and 1440 CSS pixels. It tests exact code searches, source versus related matches, page rendering, reading restoration, keyboard navigation, accessibility and lazy loading. Automated accessibility coverage is limited to the tested views and rule set. The real-player test uses YouTube playback in Chrome. Internet access and an available embedded recording are necessary for that test. Preserve a failed provider outcome separately when retrying, including the time, page controls, actual player result and fallback destination.

## Public deployment and recovery

GitHub Pages is configured for **Deploy from a branch → main → /docs**. Keep `docs/.nojekyll`. Commit and push to the V2 origin, then wait for its Pages deployment to succeed. With GitHub CLI, `gh api repos/talosivmg/CSCS1240-F26-SGuide-Web-V2/pages/builds/latest` reports the published build revision and status.

Run the same studio and synchronization checks against the public base URL. For the Python suite, set `STUDIO_LIVE_BASE` to the public URL and `STUDIO_EVIDENCE` to a separate public QA report. Compare all served assets with the intended commit:

```sh
python tools/verify_deployment.py https://talosivmg.github.io/CSCS1240-F26-SGuide-Web-V2/ --commit HEAD --report admin/public-integrity.json
git ls-remote origin refs/heads/main refs/tags/v2.0.0 "refs/tags/v2.0.0^{}"
```

For recovery, inspect the verified tag in a separate checkout. To restore a previous version in production, create a new commit restoring the reviewed `docs/` tree from the known-good V2 tag, push it to `main`, and repeat the public checks. Preserve release history and the protected repositories. A release tag identifies its commit through `git rev-parse "v2.0.0^{commit}"`; its annotated tag object has a different SHA.

The external animation pilot requires the owner's exact source selection and separate authorization before inspection or integration. The existing lab entry points support embedded, expanded and standalone viewing. Planning 01 owns the comparative evaluation after WO-004.
