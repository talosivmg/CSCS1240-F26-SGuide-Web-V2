# Bidirectional lecture synchronization

The browser runs used Google Chrome, the real YouTube IFrame API, the studio's timestamp controls, and original PDFs rendered by PDF.js. The course catalog contains 36 owner-supplied destinations. Playback and synchronization were exercised on the three recordings below. The provider checks for the rest of the catalog are recorded separately in [the mapping inventory](lecture-mapping.md).

| Recording and edition | Public observation |
|---|---|
| Session 25 · comprehensive Markdown | The literal search **operator overloading** produced **Seek 51:46–53:23**. Following that result selected the source passage, loaded `eU49LGG63rM` and played at 3,106.37 seconds. Returning to search restored the phrase and Session 25 filter. [Search evidence](public-search-sync-qa.json) |
| Session 25 · comprehensive Markdown and PDF | A manual player seek brought the Markdown cue within 16 pixels of the reader's top edge. Highlight-only left scroll position at 120 pixels. Independent reading, explicit return, sync pause/resume and a new manual seek overriding a document seek all passed. PDF auto-follow rendered page 15, whose timestamp control targets 3,106 seconds. Seeking while the player was paused moved the reader back to page 15. [Public run](public-live-sync-qa.json) |
| Session 14 · comprehensive Markdown | The player loaded `QzEXMGvlFf4`. Seeking from the guide produced real playback at 120.35 seconds after an embed retry. A manual player seek to 545 seconds activated the second source range, starting at 9:00. An earlier run encountered repeated provider failure at a different position, 4,380 seconds. [Successful public check](public-session14-sync-qa.json) · [Earlier observation](public-live-sync-qa.json) |
| Session 13 · supplemental PDF | On the public build at `8cfab4b`, page 10 selected the source guide's correct recording, `ysBjBxdMvwU`. After one YouTube error 5, Retry embed resumed at the requested 2,895 seconds and advanced. The point marker at 48:15 did not create coverage beyond that point. [Final public check](public-supplemental-sync-qa.json) |

The public site displayed its timestamped direct YouTube link throughout the provider interruptions. In the cited search run, the second retry recovered playback. In the final Session 13 run, the first retry recovered. These observations depend on YouTube and the browser. The [complete local run](live-sync-qa.json) exercised both editions and both reader formats without a provider interruption.

A final combined run against the public release exercised all three recordings, both formats, all three sync modes, paused seeking, search restoration and retry. [Final combined results](public-release-sync.json)

## Reproduce the browser checks

With a local Chrome installation, Node and the Playwright package available, run from the V2 repository root:

```sh
node tools/check_live_sync.cjs https://talosivmg.github.io/CSCS1240-F26-SGuide-Web-V2/ qa-result.json
```

To recheck one case, append `session25`, `session14`, `supplemental` or `search` after the output path. A local server serving `docs/` can replace the public URL. The script creates a clean browser session, records observed player positions, and reports provider failures independently from page exceptions. Review the resulting evidence before replacing an earlier record.
