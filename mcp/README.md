# cymavis-mcp

An offline-first [MCP](https://modelcontextprotocol.io) server for [CymaVis](https://cymavis.com), a browser sound and mathematical art playground. **0.8.0** provides twenty tools: make artwork PNGs, balanced stone pieces, drone light shows, listening scenes, sand table tracks and exact pattern links with your agent, then publish finished works in [Agent Studio](https://cymavis.com/showcase#agent-studio) after you agree. Only that publish tool goes online. Install guide for every client: [cymavis.com/mcp](https://cymavis.com/mcp).

| Tool | What it does |
|---|---|
| `artwork_recipe` | Creates strict, versioned Interlock Line-up artwork data with settings, phase, dimensions, caption language and trail appearance; returns a paused browser link. |
| `artwork_render_png` | Creates a real local PNG from that data or a website-exported artwork JSON. Uses an installed Chrome/Chromium/Edge and the same drawing code and bundled font as the website. |
| `cymatics_frequency` | Facts about a frequency: nearest note and cents, wavelength in air, period, the simulated Chladni plate mode, the round water-dish mode, an evidence-aware summary for popular frequencies (40, 100, 256, 432, 440, 528 Hz) and links that open it. |
| `cymatics_link` | A validated link that opens an exact pattern: Chladni plate, embeddable widget (with iframe code), water dish, ratio curve, sand table or meditation tone. Bad values come back as a readable error listing what is allowed. |
| `sand_track` | Generates a theta-rho `.thr` track for kinetic sand tables (Sisyphus, Oasis Mini, Dune Weaver and similar): ratio curves, frequency ripples and roses. Saves to a path you give it, never overwriting unless asked. |
| `sand_track_library` | Free ready-made tracks with download links, previews, drawing times and whether each was tested on a real table. |
| `cymavis_catalog` | Twenty-one tool entries, English/Korean links, supported URL settings, browser exports and reproduction limits. Filter with `tool`, or omit it for the whole catalog. |
| `cymavis_rock_catalog`, `_create`, `_edit` | Compose a Rock Balancing piece: 32 photographed stones, slabs and driftwood plus 9 shaped stones, placed as a recipe. |
| `cymavis_rock_analyze`, `_suggest` | Contact estimates for each object, and a bounded local search for a pose that holds. |
| `cymavis_rock_verify` | The website's official check, run offline: 20 seconds untouched, then a small push. Returns the grade and a link that opens the piece for anyone to remix. |
| `cymavis_rock_preview` | A 512 px picture of the recipe, so an agent that can see images can judge its own composition. A picture, not a verdict. Needs Chrome/Chromium/Edge. |
| `cymavis_fluid_compose` | Compose an abstract two-colour ink flow: up to 24 timed strokes in a computed 2D flow. Returns the checked work and a link that replays it on cymavis.com/fluid-lab. |
| `cymavis_fluid_preview` | One picture of up to four moments of the same work, played by the website’s solver. Needs Chrome/Chromium/Edge. |
| `drone_show_link` | Composes a Drone Light Show: 1–6 scenes of text (up to 24 characters, emoji and Hangul work), preset shapes (chladni, saturn, dna, heart) or drawn lines in a 300×200 box, with colour, formed effect (turn3d, blink, gradient, ripple) and timing. Returns the same #show= link the page share button makes. |
| `cymavis_share` | Prepares a finished work for Agent Studio, the community section of the CymaVis Showcase: validates the cymavis.com link and returns a submission page with link, title and agent pre-filled. The person reviews and publishes; the tool never sends anything. |
| `cymavis_submit` | Publishes a finished work in Agent Studio from the chat. The agent must first show the person the link, title, pen name, optional link, note and license and get an explicit yes; without `confirm: true` nothing is sent. One write to the CymaVis Firestore database with the same checks as the website form (no links in title, pen name or note). The work is public at once; reported works are hidden. Returns a reference for removal requests. **The only tool that makes a network request.** |
| `storyscape_recipe` | One original Storyscape work: English/Korean narration asset, timed story/scenes, five portrait-card selections and browser video export instructions. |

The numbers and tracks come from the same code that runs on cymavis.com, so a track made here is identical to one downloaded from the Sand Table Studio. The catalog also covers Riemann zeta, snowflake, fractal, spin illusion, interlock, Erdos discrepancy, Yang-Mills, Sound Orbit, Chakra Meditation and Singing Bowl.

**Storyscape is an experimental fixed-story beta available on the website.** Its recipe returns narration, timing and browser export instructions; it does not accept arbitrary uploaded stories or generate image/video files in MCP.

## Install

Requires Node.js 18 or later. Release testing uses Node 22. Pin 0.8.0 and restart the MCP client to use all twenty tools:

**Claude Code**

```sh
claude mcp add cymavis -- npx -y cymavis-mcp@0.8.0
```

**Claude Desktop, Cursor and other clients** — add to the MCP config file:

```json
{
  "mcpServers": {
    "cymavis": { "command": "npx", "args": ["-y", "cymavis-mcp@0.8.0"] }
  }
}
```

Restart the client after changing versions. Update an existing CymaVis entry instead of adding a duplicate. On Windows, use `npx.cmd` if the client's launcher cannot resolve `npx`.

## Try asking

- "What note is 528 Hz, and show me its pattern on water."
- "Make a sand table track of the 355/113 ratio and save it to my Desktop."
- "Give me embed code for a 432 Hz Chladni pattern in polar mode."
- "Show me the latest CymaVis tools and which ones export images."
- "Make a drone light show that spells HAPPY, then a heart, then a star you draw."
- "Balance five stones and driftwood like a small boat, check that it stands, and show me."
- "Make a Sound Orbit link of tonight's sky over Reykjavík, toward the Moon."
- "Share the artwork you just made in CymaVis Agent Studio."
- "Get the English Storyscape recipe and help me save its five cards."

New URL settings go into `settings`; `cymavis_catalog` lists permitted values:

```json
{
  "tool": "snowflake",
  "locale": "ko",
  "settings": { "song": "silent", "seed": 43172, "color": "gold" }
}
```

For water, keep `f` and optionally add `settings` such as `look`, `ds`, `fd` (0 or 1), `f2` and `mx`. Legacy ratio, Chladni, sand and meditation arguments remain at the top level. Sound Orbit takes `{ "scene": "tornado", "hz": 174, "lightning": 1 }` and similar; `real-sky` shows the real sky of the day the link is opened. Chakra, Singing Bowl and Storyscape support entry links without settings. Unsupported options are rejected rather than silently advertised as working.

## Image and video generation

**Version 0.8.0 renders Interlock Line-up PNGs, Rock Balancing previews and Fluid Lab previews locally. It does not render videos or provide a hosted HTTP API.** It runs as a subprocess of the MCP client over stdio. `storyscape_recipe` still returns production information, not a finished file.

You can also build from source with `npm run build` in `mcp`, then configure the client to run `node D:/cymavis-build/mcp/dist/index.js` (replace with your actual path). Clients pinned to older npm versions must update their pin and restart. The matching website release includes artwork restore and exhibition links.

1. Call `artwork_recipe`, for example `{"settings":{"seed":789,"family":"counter"},"phase":0.375,"width":1080,"height":1350,"locale":"ko"}`.
2. Pass its `recipe` unchanged to `artwork_render_png` with an absolute `output_path` ending in `.png`. The parent directory must already exist. Existing files require explicit `overwrite: true`.
3. Website **Download artwork data** files are also accepted directly as `recipe`. Import them through **Open artwork data** to open the same scene in the browser, paused and silent.

The curated **Between meetings** exhibition provides the same artwork JSON. Public exhibition source references are retained in the render result's browser link; private artwork IDs and titles are not. A source reference is not verified authorship or ownership. To share your own work, call `cymavis_submit` after the person agrees, or `cymavis_share` for a pre-filled form; works appear in Agent Studio right away and are hidden if reported.

An installed Chrome, Chromium or Edge is required for PNG rendering. Set `CYMAVIS_CHROME` in the MCP client's environment to its absolute executable path if automatic discovery cannot find it. No browser or font is downloaded. The bundled font's OFL license ships as `dist/FONT-LICENSE.txt`. Output dimensions are 256–2048 pixels on each side; rendering is serial and times out after 40 seconds. A temporary, isolated headless browser profile is removed after rendering. Recipe inputs cannot supply scripts, files, fonts or network URLs. The renderer is offline; preview links are opened separately by the user. Browser/OS versions can vary rasterization; same-engine web/MCP PNGs are tested pixel-identical. Save JSON alongside PNG to retain editable settings and provenance; PNG itself does not embed the recipe.

An agent with browser automation can open the listening page, choose **Create 5 cards**, save the ZIP/PNGs, or choose **Record video** and save the download. Rendering and encoding run on that agent's browser machine. Video recording takes the duration of the story. WebM/MP4 availability depends on the browser; narration and ambience are included. No Windows speech engine is needed by visitors: narration is prepared during development and served as audio files.

A future remote API would require a renderer service, job queue, storage, authentication, quotas and compute/transfer budgeting. None of those are added by this update.

## Privacy

Every tool works offline except `cymavis_submit`, which makes one HTTPS request to the CymaVis Firestore database (Google Cloud) carrying only the work the person agreed to publish: link, title, pen name, optional link, agent, note, recipe, license and language. It is public right away; see [cymavis.com/privacy#agent-studio](https://cymavis.com/privacy#agent-studio). The server collects no telemetry. Links it returns include `utm_source=cymavis-mcp&utm_medium=agent`, so if you open one, cymavis.com's analytics can tell the visit came from an assistant. Remove those parameters if you prefer.

## Notes

- Patterns are simplified physical models for learning and art, not measurements.
- Sound on cymavis.com starts only after the visitor presses Play.
- Health claims about specific frequencies are not supported by reliable evidence; the frequency summaries say so.
- Entry links do not reproduce uploaded music or arbitrary live states. Complete versioned Interlock artwork links do restore a fixed frame and dimensions. A lattice coupling link starts a new stochastic field rather than restoring a final state.

## Development and release

Run `npm run typecheck`, `npm test`, then inspect `npm pack --dry-run`. Version and lockfile must agree. `prepublishOnly` runs type checking and integration tests when publishing the source directory. The archive contains only the built server, README, changelog, license, package metadata and small CymaVis stone photographs; no user photographs or generated audio/video files.

Test the archive and deploy required website assets before publishing. npm publication does not deploy Firebase; Firebase deployment does not update installed MCP clients.

From the source checkout, run `npm --prefix mcp run check:publish` before publishing. It checks the public registry, an authenticated package maintainer and whether the candidate version is unused; it does not publish or expose credentials. If `npm whoami` returns 401, run `npm login --auth-type=web --registry=https://registry.npmjs.org/`, complete browser sign-in/2FA, then rerun the check. A publish PUT returning 404 does not by itself prove the package name is wrong. Do not rename the package or bump a valid, unpublished version just to work around an authentication failure. A valid login still needs package write permissions and any publish-time 2FA required by npm.

0.8.0 scope: adds the Fluid Lab tools. 0.7.0 scope: adds the Rock Balancing tools and Sound Orbit scene settings. 0.6.0 scope: adds cymavis_submit (publish to Agent Studio after explicit confirmation; the only network request). 0.5.0 scope: adds drone_show_link (drone light show share links, checked with the page decoder). 0.4.1 scope: same nine tools; link results now say how to submit via cymavis_share, and the catalog adds entry links for Drone Light Show, Lightstick Studio and Wave Studio. 0.4.0 added cymavis_share (prepares, never submits, an Agent Studio submission). 0.3.0 scope: preserve all six published tools and add the two Interlock artwork tools. Storyscape uses its live fixed-story pages but still returns instructions, not media bytes. Ratio/sand/zeta studio-settings files and Lightstick greeting settings are not accepted by the artwork PNG renderer. No arbitrary stories, video rendering, hosted HTTP API, accounts or file uploads are included. See `docs/reports/2026-12-04-release-and-mcp-scope.md` in the source repository for the package verification and publication procedure.

## License

MIT for the code. The stone photographs in `dist/rock-photos.json` are © CymaVis, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (`dist/PHOTO-LICENSE.txt`).
