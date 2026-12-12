// cymavis_rock_preview: a still picture of a recipe, so a client that can see images can look at its own piece.
// Read only: it draws the recipe's poses as they are. No physics runs and no grade is given or implied.
import { readFileSync } from 'node:fs';
import { META, normalizeRecipe, type Reply } from '../../src/lib/stone-balance/agent';
import { naturalAsset } from '../../src/lib/stone-balance/natural';
import type { StoneBalanceRecipe } from '../../src/lib/stone-balance/recipe';
import { browserPath, dumpDom } from './headless';
import { expandRecipe, type RockRuntime } from './rock';
import { InputError } from './tools';

const SIZE = 512;
const NOTE =
  'A picture of the recipe as placed, not a check: a piece that looks steady may fall and the other way round. Only cymavis_rock_verify gives the grade.';

export interface RockPreview {
  reply: Reply<unknown>;
  jpeg?: string;
}

const fail = (status: Reply<never>['status'], code: string, detail: string): RockPreview => ({
  reply: { contractVersion: '1.0', status, diagnostics: [{ code, detail }], meta: { ...META } },
});

let busy = false;
let runner: string | undefined;
let photos: Record<string, string> | undefined;
const dist = (name: string) => readFileSync(new URL(`../dist/${name}`, import.meta.url), 'utf8');

export async function rockPreview(a: { recipe: unknown; fingerprint?: string }, rt: RockRuntime = {}): Promise<RockPreview> {
  const n = await normalizeRecipe({ recipe: expandRecipe(a.recipe) });
  if (n.status !== 'ok' || !n.data) return { reply: n };
  const { recipe, fingerprint } = n.data as { recipe: StoneBalanceRecipe; fingerprint: string };
  if (a.fingerprint !== undefined && a.fingerprint !== fingerprint) return fail('conflict', 'stale-fingerprint', `recipe is ${fingerprint}`);
  if (!recipe.stones.length) return fail('invalid-input', 'empty-recipe', 'there is nothing to draw yet; add an object first');
  if (busy) return fail('conflict', 'renderer-busy', 'one preview at a time; try again when it ends');
  busy = true;
  try {
    const executable = browserPath();
    runner ??= dist('rock-runner.js').replace(/<\/script/gi, '<\\/script');
    photos ??= JSON.parse(dist('rock-photos.json')) as Record<string, string>;
    const used: Record<string, string> = {};
    for (const s of recipe.stones) {
      const src = s.asset && naturalAsset(s.asset.id)?.image.src;
      if (src) used[src] = photos[src];
    }
    const job = JSON.stringify({ stones: recipe.stones, photos: used, size: SIZE }).replace(/</g, '\\u003c');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; img-src data:"></head><body><script>${runner}</script><script>renderRockPreview(${job})</script></body></html>`;
    const dom = await dumpDom(executable, html, rt.signal);
    const found = dom.match(/<output id="cymavis-rock">(\{.*?\})<\/output>/)?.[1];
    if (!found) return fail('error', 'render-failed', 'the browser could not draw the picture');
    const { jpeg, centres } = JSON.parse(found) as { jpeg: string; centres: [number, number][] };
    return {
      jpeg,
      reply: {
        contractVersion: '1.0',
        status: 'ok',
        data: {
          fingerprint,
          image: { width: SIZE, height: SIZE, mimeType: 'image/jpeg' },
          objects: recipe.stones.map((s, i) => ({ stoneId: s.id, centrePx: centres[i], ...(s.fixed ? { fixed: true } : {}) })),
          note: NOTE,
        },
        diagnostics: [],
        meta: { ...META },
      },
    };
  } catch (e) {
    if (rt.signal?.aborted) return fail('cancelled', 'cancelled', 'the preview was cancelled');
    if (e instanceof InputError) return fail('error', 'browser-missing', e.message);
    return fail('error', 'render-failed', 'local rendering failed; check the Chrome/Chromium/Edge installation');
  } finally {
    busy = false;
  }
}
