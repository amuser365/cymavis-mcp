// End-to-end check: start dist/index.js over stdio like an MCP client would and call every tool.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// Expected ratio-page palette contract. Keep the test runnable on the package's Node 18 baseline.
const RATIO_PAGE_COLORS = [
  'cyan',
  'rainbow',
  'fire',
  'earth',
  'white',
  'gold',
  'fade',
  'spread',
  'split',
  'fan',
  'ripples',
  'comet',
];

// cymavis_submit never reaches the live database from tests: it goes to the Firestore emulator when
// FIRESTORE_EMULATOR_HOST is set, otherwise to an address that refuses connections.
const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST;
const SUBMIT_ENDPOINT = EMULATOR
  ? `http://${EMULATOR}/v1/projects/cymavis/databases/(default)/documents`
  : 'http://127.0.0.1:9/v1/projects/cymavis/databases/(default)/documents';
const client = new Client({ name: 'cymavis-mcp-check', version: '0.0.0' });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ['dist/index.js'],
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined)),
      CYMAVIS_SUBMIT_ENDPOINT: SUBMIT_ENDPOINT,
    },
  }),
);

const call = async (name, args = {}) => {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content[0].text;
  return { isError: !!res.isError, text, data: res.isError ? null : JSON.parse(text) };
};

// Tools are listed
const { tools } = await client.listTools();
assert.deepEqual(tools.map((t) => t.name).sort(), [
  'artwork_recipe',
  'artwork_render_png',
  'cymatics_frequency',
  'cymatics_link',
  'cymavis_catalog',
  'cymavis_fluid_compose',
  'cymavis_fluid_preview',
  'cymavis_rock_analyze',
  'cymavis_rock_catalog',
  'cymavis_rock_create',
  'cymavis_rock_edit',
  'cymavis_rock_preview',
  'cymavis_rock_suggest',
  'cymavis_rock_verify',
  'cymavis_share',
  'cymavis_submit',
  'drone_show_link',
  'sand_track',
  'sand_track_library',
  'storyscape_recipe',
]);

// Fluid Lab: a checked link, the same work in the preview, bad input refused
{
  const work = { title: 'Check', strokes: [{ at: 0, seconds: 1, from: [0.2, 0.5], to: [0.7, 0.5] }], picture: 1 };
  const c = await call('cymavis_fluid_compose', work);
  assert.match(c.data.link.en, /^https:\/\/cymavis\.com\/fluid-lab#flow=[\w-]+$/);
  assert.equal(c.data.work.strokes[0].width, 0.035);
  assert.equal((await call('cymavis_share', { work_url: c.data.link.ko })).isError, false);
  assert.equal((await call('cymavis_fluid_compose', { title: 'empty' })).isError, true);
  assert.equal((await call('cymavis_fluid_compose', { ...work, title: 'see https://x.y' })).isError, true);
  const p = await client.callTool({ name: 'cymavis_fluid_preview', arguments: { ...work, times: [0.5, 1] } }, undefined, { timeout: 120000 });
  assert.equal(p.isError ?? false, false, p.content[0].text);
  assert.equal(JSON.parse(p.content[0].text).link.en, c.data.link.en);
  assert.ok(p.content[1].mimeType === 'image/jpeg' && p.content[1].data.length > 2000);
}

// Agent Studio share: same link rules as the website, pre-filled form, never submits
{
  const ok = await call('cymavis_share', {
    work_url: 'https://cymavis.com/interlock?seed=789&utm_source=cymavis-mcp&utm_medium=agent',
    title: '  Four   quiet orbits ',
    agent: 'claude-code',
    locale: 'ko',
  });
  assert.equal(ok.isError, false);
  assert.equal(ok.data.work_url, 'https://cymavis.com/interlock?seed=789');
  assert.equal(ok.data.tool, 'interlock');
  const submit = new URL(ok.data.submit_url);
  assert.equal(submit.origin + submit.pathname, 'https://cymavis.com/ko/showcase/submit');
  assert.equal(submit.searchParams.get('url'), 'https://cymavis.com/interlock?seed=789');
  assert.equal(submit.searchParams.get('title'), 'Four quiet orbits');
  assert.equal(submit.searchParams.get('agent'), 'claude-code');
  assert.equal(submit.searchParams.get('utm_source'), 'cymavis-mcp');
  for (const bad of ['https://evil.com/interlock', 'http://cymavis.com/chladni', 'https://cymavis.com/privacy', 'not a url'])
    assert.equal((await call('cymavis_share', { work_url: bad })).isError, true, bad);
  assert.equal((await call('cymavis_share', { work_url: 'https://cymavis.com/chladni', agent: 'robot' })).isError, true);
}

// Agent Studio submit: refuses without confirm, same checks as the website, one write.
{
  const base = {
    work_url: 'https://cymavis.com/water?f=528&color=gold&utm_source=cymavis-mcp',
    title: 'Gold at 528',
    pen_name: 'test-pen',
    license: 'cc-by',
    agent: 'claude-code',
    note: 'Made in the MCP test.',
    recipe: { tool: 'water', f: 528 },
  };
  const tool = tools.find((t) => t.name === 'cymavis_submit');
  assert.equal(tool.annotations.openWorldHint, true);
  assert.match(tool.description, /explicit yes/);
  for (const t of tools.filter((x) => x.name !== 'cymavis_submit')) assert.notEqual(t.annotations?.openWorldHint, true, t.name);
  const noConfirm = await call('cymavis_submit', { ...base, confirm: false });
  assert.equal(noConfirm.isError, true);
  assert.match(noConfirm.text, /Not submitted/);
  const linkInNote = await call('cymavis_submit', { ...base, confirm: true, note: 'see https://spam.example' });
  assert.equal(linkInNote.isError, true);
  assert.match(linkInNote.text, /note: .*no links/);
  const badUrl = await call('cymavis_submit', { ...base, confirm: true, work_url: 'https://evil.com/water' });
  assert.equal(badUrl.isError, true);
  const sent = await call('cymavis_submit', { ...base, confirm: true });
  if (EMULATOR) {
    assert.equal(sent.isError, false, sent.text);
    assert.equal(sent.data.published, true);
    assert.equal(sent.data.work_url, 'https://cymavis.com/water?f=528&color=gold');
    assert.equal(sent.data.tool, 'water');
    assert.match(sent.data.id, /^[0-9a-f-]{36}$/);
    const doc = await (await fetch(`${SUBMIT_ENDPOINT}/agentStudioSubmissions/${sent.data.id}`)).json();
    assert.equal(doc.fields.source.stringValue, 'mcp');
    assert.equal(doc.fields.status.stringValue, 'published');
    assert.equal(doc.fields.recipe.stringValue, '{"tool":"water","f":528}');
    console.log('cymavis_submit wrote one published document to the emulator.');
  } else {
    assert.equal(sent.isError, true);
    assert.match(sent.text, /request failed.*showcase\/submit\?url=/s);
  }
}

// Frequency facts
const f528 = await call('cymatics_frequency', { hz: 528 });
assert.equal(f528.data.note, 'C5');
assert.equal(f528.data.waterDishMode.m, 5);
assert.equal(f528.data.waterDishMode.n, 5);
assert.match(f528.data.summary, /528 Hz/);
assert.match(
  f528.data.links.chladni,
  /^https:\/\/cymavis\.com\/chladni\?f=528&mode=lissajous&color=fire&utm_source=cymavis-mcp/,
);
assert.match(f528.data.links.meditate, /meditate\?hz=528/);
const f7 = await call('cymatics_frequency', { hz: 7.83 });
assert.ok(!f7.data.links.chladni && !f7.data.waterDishMode, 'out-of-range tools are left out');
assert.ok((await call('cymatics_frequency', { hz: 0 })).isError);
const ko = await call('cymatics_frequency', { hz: 432, locale: 'ko' });
assert.match(ko.data.links.page, /cymavis\.com\/ko\/frequency\/432-hz/);

// Links: valid and invalid
const chl = await call('cymatics_link', { tool: 'chladni', f: 432, mode: 'polar', color: 'cyan' });
assert.match(chl.data.url, /\/chladni\?f=432&mode=polar&color=cyan&utm_source=cymavis-mcp&utm_medium=agent$/);
const bad = await call('cymatics_link', { tool: 'chladni', f: 432, mode: 'square' });
assert.ok(bad.isError && /mode must be one of: chladni, grid/.test(bad.text));
assert.ok((await call('cymatics_link', { tool: 'water', f: 9000 })).isError);
assert.match((await call('cymatics_link', { tool: 'water', f: 528 })).data.opens, /mode \(5, 5\)/);
assert.match(
  (await call('cymatics_link', { tool: 'embed', f: 528 })).data.opens,
  /<iframe src="https:\/\/cymavis\.com\/embed\?f=528/,
);
assert.match(
  (await call('cymatics_link', { tool: 'ratio', k: '355-113', color: 'gold' })).data.url,
  /ratio-visualizer\?k=355-113&color=gold/,
);
// The ratio page now uses the shared palette; advertised and accepted colors must match it.
const linkTool = tools.find((tool) => tool.name === 'cymatics_link');
const ratioDescription = linkTool.description.split('\n').find((line) => line.startsWith('- ratio:'));
assert.ok(ratioDescription?.includes(`color (${RATIO_PAGE_COLORS.join('|')})`));
for (const color of RATIO_PAGE_COLORS) {
  const ratio = await call('cymatics_link', { tool: 'ratio', k: '3-2', color });
  assert.equal(ratio.isError, false, `ratio accepts the site's ${color} palette`);
  const url = new URL(ratio.data.url);
  assert.equal(url.pathname, '/ratio-visualizer');
  assert.equal(url.searchParams.get('k'), '3-2');
  assert.equal(url.searchParams.get('color'), color);
}
const badColor = await call('cymatics_link', { tool: 'ratio', k: '3-2', color: 'not-a-palette' });
assert.ok(badColor.isError && badColor.text.includes(`color must be one of: ${RATIO_PAGE_COLORS.join(', ')}.`));
assert.ok((await call('cymatics_link', { tool: 'ratio', k: '1' })).isError);
assert.match(
  (await call('cymatics_link', { tool: 'sand', pattern: 'rose', petals: 9 })).data.url,
  /sand-table\?p=rose&petals=9&twist=0\.04/,
);
assert.ok((await call('cymatics_link', { tool: 'meditate', hz: 440 })).isError, '440 is not a meditation tone');

// Sand track: same points as the studio-made file shipped on the site
const dir = mkdtempSync(join(tmpdir(), 'cymavis-mcp-'));
try {
  const out = join(dir, 'ripple.thr');
  const made = await call('sand_track', { pattern: 'ripple', hz: 440, rings: 24, depth: 0.35, output_path: out });
  assert.equal(made.data.savedTo, out);
  const points = (text) => text.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  const shipped = readFileSync(new URL('../../public/thr-samples/cymavis-ripple-440hz.thr', import.meta.url), 'utf8');
  assert.deepEqual(points(readFileSync(out, 'utf8')), points(shipped), 'matches the site’s 440 Hz ripple track');
  assert.ok((await call('sand_track', { pattern: 'ripple', output_path: out })).isError, 'refuses to overwrite');
  assert.ok(!(await call('sand_track', { pattern: 'ripple', output_path: out, overwrite: true })).isError);
  assert.ok((await call('sand_track', { output_path: 'relative.thr' })).isError, 'needs an absolute path');
  assert.ok((await call('sand_track', { output_path: join(dir, 'x.txt') })).isError, 'needs .thr');
  assert.ok(!existsSync(join(dir, 'x.txt')));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const small = await call('sand_track', { pattern: 'ratio', k: '3-2', include_text: true });
assert.match(small.data.thr, /^# CymaVis Sand Table Studio/);
assert.equal(small.data.params.turns, 2, 'ratio closes after 2 turns by default');
const big = await call('sand_track', { pattern: 'ratio', k: '355-113', include_text: true });
assert.ok(big.isError && /too large/.test(big.text));
const noFile = await call('sand_track', { pattern: 'rose' });
assert.ok(noFile.data.hint && !noFile.data.thr);

// Library
const lib = await call('sand_track_library');
assert.equal(lib.data.tracks.length, 17);
assert.ok(lib.data.tracks.every((t) => t.thr.endsWith('.thr')));

// Latest catalog and settings are bundled offline from the same source as /data/tools.json.
const catalog = await call('cymavis_catalog');
assert.equal(catalog.data.tools.length, 21);
assert.equal(catalog.data.rendersMediaFiles, true);
assert.equal(catalog.data.mediaRendering.video, false);
for (const item of catalog.data.tools) {
  assert.equal(new URL(item.links.en).pathname, `/${item.id}`);
  assert.equal(new URL(item.links.ko).pathname, `/ko/${item.id}`);
}
assert.ok((await call('cymavis_catalog', { tool: 'unknown' })).isError);
// 0.4.1: entry links for newer pages, and link results point agents to cymavis_share.
for (const id of ['drone-show', 'lightstick', 'gravitational-waves']) {
  const r = await call('cymatics_link', { tool: id });
  assert.equal(new URL(r.data.url).pathname, `/${id}`);
  assert.match(r.data.share, /cymavis_share/);
  assert.equal((await call('cymatics_link', { tool: id, settings: { seed: 1 } })).isError, true);
}
assert.match((await call('cymatics_link', { tool: 'chladni', f: 432 })).data.share, /cymavis_share/);
{
  const show = Buffer.from(JSON.stringify({ scenes: [{ k: 't', v: 'HELLO', c: '#ffcc66', e: 'auto' }], move: 4, hold: 3, scatter: 0.5 })).toString('base64url');
  const r = await call('cymavis_share', { work_url: `https://cymavis.com/drone-show#show=${show}`, title: 'Hello drones' });
  assert.equal(r.isError, false, JSON.stringify(r));
  assert.equal(r.data.tool, 'drone-show');
  assert.match(r.data.work_url, /#show=/);
}

// 0.5.0: drone show links use the page's own share format and pass its decoder.
{
  const r = await call('drone_show_link', {
    scenes: [
      { type: 'text', text: '  HELLO   드론 ✨ ', color: '#FFD27A', effect: 'ripple' },
      { type: 'preset', preset: 'heart' },
      { type: 'drawing', strokes: [[[20, 100], [150, 20.4], [280, 100], [150, 180], [20, 100]]], color: '#8fe3ff' },
    ],
    move: 4,
    hold: 3,
    locale: 'ko',
  });
  assert.equal(r.isError, false, JSON.stringify(r));
  const u = new URL(r.data.url);
  assert.equal(u.pathname, '/ko/drone-show');
  assert.equal(u.searchParams.get('utm_source'), 'cymavis-mcp');
  const show = JSON.parse(Buffer.from(u.hash.replace(/^#show=/, ''), 'base64url').toString('utf8'));
  assert.deepEqual(show.scenes[0], { k: 't', v: 'HELLO 드론 ✨', c: '#ffd27a', e: 'ripple' });
  assert.deepEqual(show.scenes[1], { k: 'p', v: 'heart', e: 'auto' });
  assert.deepEqual(show.scenes[2].s[0].slice(0, 4), [20, 100, 150, 20]);
  assert.equal(show.scatter, 0.5);
  assert.equal(r.data.loop_seconds, 21);
  assert.match(r.data.share, /cymavis_share/);
  const shared = await call('cymavis_share', { work_url: r.data.url, title: 'Drones' });
  assert.equal(shared.isError, false, JSON.stringify(shared));
  assert.equal(shared.data.tool, 'drone-show');
  assert.ok(!shared.data.work_url.includes('utm_'));
  for (const bad of [
    { scenes: [] },
    { scenes: [{ type: 'text', text: 'x'.repeat(25) }] },
    { scenes: [{ type: 'text', text: '   ' }] },
    { scenes: [{ type: 'text', text: 'hi', color: 'red' }] },
    { scenes: [{ type: 'preset', preset: 'star' }] },
    { scenes: [{ type: 'drawing', strokes: [[[0, 0], [301, 10]]] }] },
    { scenes: [{ type: 'drawing', strokes: [[[0, 0]]] }] },
    { scenes: [{ type: 'preset', preset: 'dna' }], move: 1 },
    { scenes: [{ type: 'preset', preset: 'dna' }], scatter: 2 },
  ])
    assert.equal((await call('drone_show_link', bad)).isError, true, JSON.stringify(bad));
  const many = Array.from({ length: 901 }, (_, i) => [i % 300, (i * 7) % 200]);
  assert.equal((await call('drone_show_link', { scenes: [{ type: 'drawing', strokes: [many] }] })).isError, true);
}
assert.equal((await call('cymavis_catalog', { tool: 'ratio' })).data.tools[0].id, 'ratio-visualizer');
const examples = [
  ['water', { f: 528, look: 'light', color: 'gold', ds: 1.2, fd: 1, f2: 440, mx: 35 }],
  ['riemann-zeta', { scene: 'curve', t: 35, sigma: 0.6, color: 'gold' }],
  ['riemann-zeta', { scene: 'primes', n: 30 }],
  ['riemann-zeta', { scene: 'spiral', u: 38 }],
  ['snowflake', { song: 'silent', seed: 43172, color: 'gold' }],
  ['fractal', { dive: 2, color: 'ember', music: 'canon' }],
  ['spin-illusion', { shape: 2, color: 'rose', speed: 0.12 }],
  ['interlock', { set: '4-5-6', speed: -1 }],
  [
    'interlock',
    {
      scene: 'lineup',
      v: 1,
      seed: 365,
      count: 16,
      family: 'odd',
      connection: 'spokes',
      layout: 'inner',
      trail: 0.6,
      speed: 0.5,
    },
  ],
  ['erdos-discrepancy', { mode: 'base3', c: 2 }],
  ['yang-mills', { beta: 3.2 }],
];
for (const [tool, settings] of examples) {
  const args = tool === 'water' ? { tool, f: settings.f, settings } : { tool, settings };
  const result = await call('cymatics_link', { ...args, locale: 'ko' });
  assert.equal(result.isError, false, result.text);
  const url = new URL(result.data.url);
  assert.equal(url.pathname, `/ko/${tool}`);
  for (const [key, value] of Object.entries(settings)) assert.equal(url.searchParams.get(key), String(value));
}
for (const [tool, settings] of [
  ['snowflake', { song: 'upload' }],
  ['snowflake', { seed: 2.5 }],
  ['fractal', { dive: -1 }],
  ['spin-illusion', { speed: 9 }],
  ['interlock', { speed: 5 }],
  ['interlock', { scene: 'lineup', speed: 3 }],
  ['interlock', { scene: 'lineup', set: '3-2' }],
  ['interlock', { scene: 'rings', family: 'odd' }],
  ['interlock', { scene: 'lineup', v: 2 }],
  ['interlock', { scene: 'lineup', count: 25 }],
  ['yang-mills', { beta: 1 }],
  ['riemann-zeta', { scene: 'primes', t: 35 }],
  ['sound-orbit', { scene: 'night-sky' }],
  ['sound-orbit', { hz: 528 }],
  ['sound-orbit', { scene: 'deep-sea', city: 'seoul' }],
  ['sound-orbit', { scene: 'real-sky', city: 'atlantis' }],
  ['sound-orbit', { scene: 'tornado', density: 9 }],
  ['story-lab', { text: 'invented story input' }],
  ['water', { fd: 2 }],
  ['water', { f: '528' }],
]) {
  assert.ok((await call('cymatics_link', { tool, settings, ...(tool === 'water' ? { f: 528 } : {}) })).isError);
}
for (const tool of ['sound-orbit', 'chakra-meditation', 'singing-bowl', 'story-lab']) {
  assert.equal(new URL((await call('cymatics_link', { tool })).data.url).pathname, `/${tool}`);
}
assert.ok(
  (await call('cymatics_link', { tool: 'fractal', speed: 1 })).isError,
  'never silently ignores old parameters on new tools',
);

// A recipe is machine-readable production information, not a pretend media-generation result.
for (const locale of ['ko', 'en']) {
  const recipe = (await call('storyscape_recipe', { locale })).data;
  const narration = JSON.parse(
    readFileSync(
      new URL(`../../src/content/storyscape/narration${locale === 'en' ? '-en' : ''}.json`, import.meta.url),
      'utf8',
    ),
  );
  assert.equal(recipe.locale, locale);
  assert.equal(recipe.capabilities.generatesFilesInMcp, false);
  assert.equal(recipe.capabilities.hostedRenderingApi, false);
  assert.equal(recipe.capabilities.arbitraryStoryInput, false);
  assert.match(recipe.status, /fixed-story beta/i);
  assert.match(recipe.status, /browser/i);
  assert.equal(recipe.narration.file, narration.file);
  assert.equal(recipe.narration.phrasing, 'gentle-phrasing-1');
  assert.deepEqual(
    recipe.cues.map((cue) => cue.scene),
    ['forest', 'campfire', 'night-sky'],
  );
  assert.equal(recipe.segments.length, 9);
  assert.equal(recipe.cards.items.length, 5);
  assert.equal(recipe.cards.width, 1080);
  assert.equal(recipe.cards.height, 1350);
  assert.equal(recipe.video.durationSeconds, narration.duration);
}

const artworkDir = mkdtempSync(join(tmpdir(), 'cymavis-artwork-test-'));
try {
  const made = await call('artwork_recipe', {
    settings: { family: 'counter', seed: 789, trail: 0.3456 },
    phase: 0.375,
    width: 512,
    height: 640,
    locale: 'ko',
  });
  assert.equal(made.isError, false);
  assert.equal(made.data.recipe.timeline.phase, 0.375);
  assert.equal(new URL(made.data.url).searchParams.get('trail'), '0.3456');
  const recipe = made.data.recipe,
    output = join(artworkDir, 'frame.png');
  const { version: _version, ...params } = recipe.params;
  const link = await call('cymatics_link', {
    tool: 'interlock',
    settings: {
      scene: 'lineup',
      v: 1,
      ...params,
      av: 1,
      phase: recipe.timeline.phase,
      width: 512,
      height: 640,
      lang: 'ko',
      motion: 'full',
    },
  });
  assert.equal(link.isError, false, link.text);
  assert.equal(new URL(link.data.url).searchParams.get('phase'), '0.375');
  assert.ok(
    (await call('cymatics_link', { tool: 'interlock', settings: { scene: 'lineup', av: 1, phase: 0.375 } })).isError,
  );
  assert.ok((await call('cymatics_link', { tool: 'interlock', settings: { scene: 'rings', av: 1 } })).isError);
  assert.ok((await call('artwork_recipe', { phase: 1 })).isError);
  assert.ok((await call('artwork_recipe', { width: 2049 })).isError);
  assert.ok((await call('artwork_recipe', { settings: { count: 200 } })).isError);
  assert.ok(
    (await call('artwork_render_png', { recipe: { ...recipe, rendererVersion: 'future' }, output_path: output }))
      .isError,
  );
  assert.ok((await call('artwork_render_png', { recipe, output_path: 'relative.png' })).isError);
  assert.ok((await call('artwork_render_png', { recipe, output_path: join(artworkDir, 'frame.jpg') })).isError);
  assert.ok(
    (await call('artwork_render_png', { recipe, output_path: join(artworkDir, 'missing', 'frame.png') })).isError,
  );
  recipe.parentId = 'lineup-first-light-v1';
  recipe.id = 'private-test-artwork';
  recipe.title = 'Private test title';
  {
    // 0.5.0: the whole artwork_recipe result (recipe + url + note + share) is accepted as well.
    const whole = (await call('artwork_recipe', { settings: { seed: 5 } })).data;
    const r = await call('artwork_render_png', { recipe: whole, output_path: join(artworkDir, 'whole.png') });
    assert.equal(r.isError, false, r.text);
    assert.ok((await call('artwork_render_png', { recipe: { ...whole, extra: 1 }, output_path: join(artworkDir, 'whole2.png') })).isError);
  }
  const rendered = await call('artwork_render_png', { recipe, output_path: output });
  assert.equal(rendered.isError, false, rendered.text);
  assert.equal(new URL(rendered.data.url).searchParams.get('origin'), recipe.parentId);
  assert.equal(rendered.data.url.includes(recipe.id), false);
  assert.equal(rendered.data.url.includes('Private'), false);
  const png = readFileSync(output);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 512);
  assert.equal(png.readUInt32BE(20), 640);
  assert.ok((await call('artwork_render_png', { recipe, output_path: output })).isError);
  assert.deepEqual(readFileSync(output), png);
  assert.equal((await call('artwork_render_png', { recipe, output_path: output, overwrite: true })).isError, false);
  assert.deepEqual(readFileSync(output), png, 'repeat renders are byte-identical');
} finally {
  rmSync(artworkDir, { recursive: true, force: true });
  await client.close();
}
const unavailable = new Client({ name: 'missing-browser-check', version: '1' });
try {
  await unavailable.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['dist/index.js'],
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined)),
        CYMAVIS_CHROME: join(tmpdir(), 'cymavis-browser-that-does-not-exist.exe'),
      },
    }),
  );
  const recipeResult = await unavailable.callTool({ name: 'artwork_recipe', arguments: {} });
  const recipe = JSON.parse(recipeResult.content[0].text).recipe;
  const result = await unavailable.callTool({
    name: 'artwork_render_png',
    arguments: { recipe, output_path: join(tmpdir(), 'cymavis-missing-browser.png') },
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /CYMAVIS_CHROME/);
} finally {
  await unavailable.close();
}
console.log('cymavis-mcp checks passed');
