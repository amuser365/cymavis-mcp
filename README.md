# cymavis-mcp

[![amuser365/cymavis-mcp MCP server](https://glama.ai/mcp/servers/amuser365/cymavis-mcp/badges/score.svg)](https://glama.ai/mcp/servers/amuser365/cymavis-mcp)

MCP server for [CymaVis](https://cymavis.com/mcp?utm_source=github): offline sound and math art for coding agents. Artwork PNGs, kinetic sand table `.thr` tracks, Chladni and cymatics facts and links, balanced stones, ink flows and share links, all computed locally. Only `cymavis_submit` goes online, to publish a work after you agree. No API key, no hosted API, no telemetry.

```bash
claude mcp add cymavis -- npx -y cymavis-mcp@0.8.0
```

Other clients:

```json
{ "mcpServers": { "cymavis": { "command": "npx", "args": ["-y", "cymavis-mcp@0.8.0"] } } }
```

Per-client install steps and starter prompts: [cymavis.com/mcp](https://cymavis.com/mcp?utm_source=github). Tool reference: [mcp/README.md](mcp/README.md).

## Try it on Glama

The [Glama listing](https://glama.ai/mcp/servers/amuser365/cymavis-mcp) lets you browse the server's tools, check its quality score and test it online with [MCP Inspector](https://glama.ai/mcp/inspector) before installing.

## Tools

| Tool | What it does |
|---|---|
| `cymavis_catalog` | CymaVis tools, the URL settings each accepts, and what can be reproduced |
| `artwork_recipe` | A versioned Interlock Line-up frame recipe |
| `artwork_render_png` | Renders that frame to a PNG locally with an installed Chrome, Chromium or Edge (no browser download) |
| `cymatics_frequency` | Chladni and cymatics facts for a frequency |
| `cymatics_link` | An exact link that opens the same pattern on cymavis.com |
| `sand_track` | A `.thr` track for kinetic sand tables |
| `sand_track_library` | The free track library |
| `storyscape_recipe` | The fixed Storyscape story, narration timeline and card selections |
| `drone_show_link` | A Drone Light Show share link from text, preset shapes and drawn lines, checked with the page's own decoder |
| `cymavis_share` | Checks a finished cymavis.com artwork link and returns a pre-filled Agent Studio submission page. It makes no network request and never submits on its own |
| `cymavis_submit` | Publishes a finished work in Agent Studio after you have seen and agreed to what will be public. The only tool that makes a network request |
| `cymavis_rock_catalog`, `_create`, `_edit`, `_analyze`, `_suggest`, `_verify`, `_preview` | Compose balanced stones and driftwood, check them with the website's 2D physics, see a picture and get a link |
| `cymavis_fluid_compose` | An abstract two-colour ink flow from up to 24 timed strokes, with a link that replays it |
| `cymavis_fluid_preview` | One picture of up to four moments of that flow, drawn with an installed Chrome, Chromium or Edge |

## Repository layout

- `mcp/`: the server, build script and tests
- `src/`: the subset of cymavis.com site modules the server bundles (frequencies, sand table paths, artwork renderer and so on). The website itself is not in this repository
- `public/`: the bundled font, small stone photographs and one sample track used by the tests

```bash
cd mcp
npm ci
npm test        # builds dist/ and runs the checks
```

Published to npm as [`cymavis-mcp`](https://www.npmjs.com/package/cymavis-mcp) and to the official MCP Registry as `com.cymavis/cymavis-mcp`.

## License

Code: MIT ([LICENSE](LICENSE)). The bundled Lightstick font is under the SIL Open Font License ([public/fonts/lightstick/OFL.txt](public/fonts/lightstick/OFL.txt)). The stone photographs in `public/rock-balancing/` are © CymaVis, [CC BY 4.0](public/rock-balancing/LICENSE.txt).
