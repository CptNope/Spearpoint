# ADR 0052: Sharing maps as links and files

- **Status:** Accepted
- **Date:** 2026-12-09
- **Area:** Maps, tools
- **Builds on:** [ADR 0050](0050-maps-as-data.md) (maps are data), [ADR 0051](0051-map-editor.md) (the map editor)

## Context

The editor could export a map file and import one, but only into the editor. To play someone's map you had to:
1. Download their file.
2. Open the editor and import it.
3. Save it.
4. Go back to the game.

The game is a static site on GitHub Pages, so there's no server to upload maps to.

## Decision

**A link carries the whole map.** The editor's **Share** builds two links:
- **Play link:** `index.html#map=<code>`.
- **Editor link:** `editor.html#map=<code>`.

The code sits after `#`, so it never reaches a server. The map is never uploaded, and the link needs no account and has no expiry.

**The encoding is lossless and compact** (`mapdata.js`):
- **Heights:** each one is stored as the error of predicting it from its neighbours (left + up − up-left). On smooth ground that error is nearly zero, and it's written as zigzag varints.
- **Everything else** is JSON.
- **Compression and text:** both parts are deflated together with the browser's `CompressionStream` and written in base64url, behind a version tag (`S1`).
- **Size:** the shipped maps come out at 12.7–15.2 K characters, against about 30 K for the plain deflated JSON. Maps with flatter ground come out smaller.

**Opening a link:**
- **When it's read:** `config.js` reads `#map=` before anything is built. It uses a top-level `await`, which every module importing it waits for.
- **The map:** it's listed with your maps as `custom:<id>`. The id is a hash of the code, so opening the same link twice keeps one copy.
- **In the game:** the game keeps a copy in your maps and rewrites the address to `?map=custom:<id>`. A reload or a map change then works as for any other map, and the address doesn't carry the code any further.
- **A bad link:** a damaged, truncated or foreign link is refused with the reason on the start screen, and the game falls back to its usual map.
- **In the editor:** an editor link opens the map as a new, unsaved map.

**Share is refused while the map check lists errors,** so a link can't hand someone a map whose armies can't reach each other.

**Map files load from the start screen.** **Load map file** plays a `.json` map file (Export → Map file) straight away and keeps it in your maps. A broken file is refused with the reason.

## Consequences

**Discord can't take a link.** Its messages stop at 2,000 characters, and posts on X are shorter still, and no lossless encoding fits a hand-painted map in that: the heights alone are 12,321 numbers. Share says so and points to the map file. Discord carries files well, and the file loads with one click from the start screen.

**Links are long, about 13 KB.** Browsers, email, Slack, WhatsApp and iMessage take them; some sites shorten or cut very long addresses.

**Browser support:** the format depends on `CompressionStream` with `deflate-raw` (Chrome 103+, Safari 16.4+, Firefox 113+). Older browsers can't open a link, but can still load map files.

**Tests:** `tests/links_test.py` checks:
- exact round trips and sizes;
- refusal of damaged and foreign links;
- a play link opening, keeping one copy, rewriting the address and surviving a reload;
- the start screen's message for a bad link;
- Load map file;
- Share refused with check errors;
- both links working from the editor.
