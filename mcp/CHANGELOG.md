# Changelog

## 0.8.0 — 2026-12-12

- Add two Fluid Lab tools. `cymavis_fluid_compose` turns up to 24 timed ink strokes, two colours and a few flow settings into a checked work and a `cymavis.com/fluid-lab#flow=` link that anyone can open, replay and remix. `cymavis_fluid_preview` plays the same work with the website's own 2D flow solver in an installed Chrome/Chromium/Edge, offline, and returns one picture of up to four moments. Fine detail differs a little between devices and grid sizes.
- `cymavis_share` and `cymavis_submit` accept Fluid Lab links. The catalog lists Fluid Lab (21 entries, catalog 2026-12-12.2).
- `cymavis_rock_verify` checks pieces of five or more layers again with firmer contacts (sb-physics-3) when the standard check fails them, as the website does. Smaller pieces keep the same grades and hashes. The tools still take up to 8 objects; the page takes 100.
- The eighteen existing tools and their inputs are unchanged.

## 0.7.0 — 2026-12-12

- Add seven Rock Balancing tools, all offline: `cymavis_rock_catalog`, `_create`, `_edit`, `_analyze`, `_verify`, `_suggest` and `_preview`. They compose stones, slabs and driftwood as a recipe and run the website's own deterministic 2D physics check. `_verify` returns the grade and a link that opens the piece on cymavis.com/rock-balancing (the link carries the recipe, never the grade). `_preview` returns a 512 px picture of the recipe drawn by the website's renderer; it needs an installed Chrome/Chromium/Edge.
- `cymatics_link` builds Sound Orbit scenes through `settings`: scene, tone, mix and seed, plus city, view and constellation lines for Tonight's Sky (the real sky of the day the link is opened) and density, viewpoint and lightning for Tornado. Before, Sound Orbit was an entry link only.
- New dependency: `@dimforge/rapier2d-deterministic-compat` 0.21.0. The package now includes small photographs of stones, licensed CC BY 4.0 (`dist/PHOTO-LICENSE.txt`); the code stays MIT.
- The eleven existing tools and their inputs are unchanged.

## 0.6.0 — 2026-12-07

- Add `cymavis_submit`: publishes a finished work in Agent Studio on the CymaVis Showcase from the chat. Requires `confirm: true`, which the tool description reserves for after the person has seen the link, title, pen name, optional link, note and license and agreed. Same checks as the website form (shared `validateSubmission`; no links in title, pen name or note), utm parameters removed from the work link, recipe accepted as an object or JSON string. One HTTPS write to the CymaVis Firestore database; the work is public right away (post-moderation: reported works are hidden). Returns a reference for removal requests. On failure nothing is published and a pre-filled form link is returned instead.
- This is the first and only tool that makes a network request; every other tool remains offline and the server still collects no telemetry. Only `cymavis_submit` has `openWorldHint: true`.
- `cymavis_share` and link results describe the new instant publishing; inputs unchanged.

## 0.5.0 — 2026-12-07

- Add `drone_show_link`: compose a Drone Light Show of 1–6 scenes (text up to 24 characters, preset chladni/saturn/dna/heart, or drawn lines in a 300×200 box) with colour, formed effect and timing. Returns a cymavis.com/drone-show#show= link in the page's own share format, checked with the page's decoder, plus loop length and whether the link fits Agent Studio (2000 characters). No file is rendered; the page records MP4 itself.
- `artwork_render_png` also accepts the whole `artwork_recipe` result (it takes its `recipe` field), a common slip that 0.4.1 rejected as "Unknown field in artwork".
- The other nine tools and their inputs are unchanged; `cymatics_link` drone-show entry links still work.

## 0.4.1 — 2026-12-07

- Results that carry a work link (`cymatics_link`, `artwork_recipe`, `artwork_render_png`) add a `share` note pointing to `cymavis_share`.
- Catalog adds entry links for Drone Light Show Maker, Lightstick Studio and Wave Studio (20 entries, catalog 2026-12-07.1, same source as /data/tools.json). Their pages are set up in the browser, so they take no URL settings; `cymavis_share` accepts a drone show's #show= link.
- package.json and server.json link the public source repository (github.com/amuser365/cymavis-mcp, subfolder mcp). Lockfile: cross-spawn 7.1.2.

## 0.4.0 — 2026-12-07

- Add `cymavis_share`: validates a finished work's cymavis.com link with the same rules as the website, strips tracking parameters from the work link, and returns an Agent Studio submission page with link, title and agent pre-filled. It makes no network request and never submits; a person reviews, agrees and submits.
- Server instructions and README point to cymavis.com/mcp and Agent Studio. Existing eight tools and their inputs are unchanged.

## 0.3.0 — 2026-12-04 (published; registry installation verified)

- Accept the curated exhibition's standard artwork JSON and retain known public exhibition sources in PNG result links, without putting private IDs or titles in URLs. No submission or publication tool is added.

- Add `artwork_recipe` and `artwork_render_png` for Interlock Line-up only: a strict, versioned scene recipe and actual local PNG production with installed Chrome/Chromium/Edge.
- Reuse the website Canvas renderer and bundled OFL font. Include phase, dimensions, caption language and trail appearance; restore artwork links paused and silent. Validate versions, paths and bounds; protect existing files unless overwrite is explicit.
- Keep Node 18 compatibility and existing six tools. No new runtime dependencies, automatic browser download, hosted rendering API or video renderer.
- Align package and lockfile at 0.3.0; update Storyscape metadata to the already-live fixed-story beta. Its MCP tool still returns instructions rather than image/video files.

## 0.2.0 — release candidate, 2026-12-02

- Keep the original four tools and their input contracts.
- Fix ratio palette compatibility with all twelve current shared colors.
- Add `cymavis_catalog` with seventeen current tool entries, shared with static `/data/tools.json`.
- Extend `cymatics_link` for the latest visual tools through validated `settings`, including water lighting/size/Faraday/second-tone options.
- Add `storyscape_recipe` with Korean/English narration, independent timelines, five-card selections and browser video export instructions.
- Explicitly mark Storyscape's pending website deployment and distinguish a recipe from rendering actual files.
- Add release-time checks. Keep network access, dependencies and local file-write behavior unchanged.

## 0.1.0

- Frequency facts, validated links, local `.thr` generation and the free track library.
