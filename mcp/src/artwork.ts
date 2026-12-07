import { existsSync, lstatSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import {
  artworkQuery,
  createLineupArtwork,
  parseArtwork,
  ArtworkError,
  type ArtworkRecipe,
} from '../../src/lib/artwork-recipe';
import { DEFAULT_LINEUP, type LineupRecipe } from '../../src/lib/interlock-lineup';
import { artworkShareQuery } from '../../src/lib/showcase';
import { InputError } from './tools';

const exec = promisify(execFile);
let busy = false;
export function makeArtwork(
  settings: Partial<LineupRecipe> = {},
  phase = 0,
  render: Partial<ArtworkRecipe['render']> = {},
) {
  try {
    // Strict parsing rejects unsupported inputs; it never turns an invalid request into a default image.
    const recipe = parseArtwork({
      ...createLineupArtwork(),
      params: { ...DEFAULT_LINEUP, ...settings },
      timeline: { phase },
      render: { ...createLineupArtwork().render, ...render },
    });
    return {
      recipe,
      url: `https://cymavis.com${recipe.render.locale === 'ko' ? '/ko' : ''}/interlock?${artworkQuery(recipe)}&utm_source=cymavis-mcp&utm_medium=agent`,
      note: 'Artwork links require the website version containing artwork support. Opening restores a paused, silent frame. PNG only; no sound or video is generated.',
    };
  } catch (e) {
    if (e instanceof ArtworkError) throw new InputError(e.message);
    throw e;
  }
}
function browserPath() {
  if (process.env.CYMAVIS_CHROME) {
    const p = process.env.CYMAVIS_CHROME;
    if (!isAbsolute(p) || !existsSync(p) || !lstatSync(p).isFile())
      throw new InputError('CYMAVIS_CHROME must point to an installed Chrome/Chromium/Edge executable.');
    return p;
  }
  const candidates =
    process.platform === 'win32'
      ? [
          join(process.env.PROGRAMFILES || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
          join(process.env.LOCALAPPDATA || 'C:/', 'Google/Chrome/Application/chrome.exe'),
          join(process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/opt/google/chrome/chrome'];
  const found = candidates.find((p) => existsSync(p));
  if (!found)
    throw new InputError(
      'PNG rendering needs an installed Chrome/Chromium/Edge. Set CYMAVIS_CHROME to its absolute executable path. No browser is downloaded automatically.',
    );
  return found;
}
/** The whole artwork_recipe result is often passed by mistake; take its recipe field then. */
function unwrapRecipeResult(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const v = value as Record<string, unknown>;
  const keys = Object.keys(v);
  const wrapper = ['recipe', 'url', 'note', 'share'];
  return v.recipe && typeof v.recipe === 'object' && keys.every((k) => wrapper.includes(k)) ? v.recipe : value;
}

export async function renderArtworkPng(value: unknown, outputPath: string, overwrite = false) {
  let recipe: ArtworkRecipe;
  try {
    recipe = parseArtwork(unwrapRecipeResult(value));
  } catch (e) {
    throw new InputError(e instanceof Error ? e.message : 'Invalid artwork recipe.');
  }
  if (!isAbsolute(outputPath) || !outputPath.toLowerCase().endsWith('.png'))
    throw new InputError('output_path must be an absolute .png path.');
  const destination = resolve(outputPath);
  if (!existsSync(dirname(destination))) throw new InputError('The output directory must already exist.');
  if (existsSync(destination)) {
    if (!overwrite) throw new InputError('output_path already exists. Pass overwrite: true to replace it.');
    if (lstatSync(destination).isSymbolicLink() || !lstatSync(destination).isFile())
      throw new InputError('Output must be a regular file, not a symlink or directory.');
  }
  if (busy) throw new InputError('A PNG render is already running. Try again after it finishes.');
  const executable = browserPath();
  const runner = readFileSync(new URL('../dist/artwork-runner.js', import.meta.url), 'utf8');
  const tempRoot = resolve(tmpdir());
  const temp = mkdtempSync(join(tempRoot, 'cymavis-lineup-'));
  busy = true;
  try {
    // Do not put titles, IDs or provenance into the browser document. They are not drawing inputs.
    const { id: _id, title: _title, parentId: _parent, ...visual } = recipe;
    const data = JSON.stringify(visual).replace(/</g, '\\u003c');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; font-src data:; style-src 'unsafe-inline'"></head><body><script>${runner.replace(/<\/script/gi, '<\\/script')}</script><script>renderCymaVisArtwork(${data})</script></body></html>`;
    const input = join(temp, 'render.html');
    writeFileSync(input, html);
    const { stdout } = await exec(
      executable,
      [
        '--headless',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-sync',
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND',
        `--user-data-dir=${join(temp, 'profile')}`,
        '--virtual-time-budget=3000',
        '--dump-dom',
        pathToFileURL(input).href,
      ],
      { timeout: 40000, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
    );
    const encoded = stdout.match(/<output id="cymavis-png">data:image\/png;base64,([A-Za-z0-9+/=]+)<\/output>/)?.[1];
    if (!encoded) throw new InputError('The browser could not complete the frame or load its bundled font.');
    const png = Buffer.from(encoded, 'base64');
    if (
      png.length < 24 ||
      png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      png.readUInt32BE(16) !== recipe.render.width ||
      png.readUInt32BE(20) !== recipe.render.height
    )
      throw new InputError('The renderer returned an invalid PNG. No output was written.');
    writeFileSync(destination, png, { flag: overwrite ? 'w' : 'wx' });
    return {
      savedTo: destination,
      format: 'png',
      bytes: png.length,
      width: recipe.render.width,
      height: recipe.render.height,
      rendererVersion: recipe.rendererVersion,
      recipe,
      url: `https://cymavis.com${recipe.render.locale === 'ko' ? '/ko' : ''}/interlock?${artworkShareQuery(recipe)}&utm_source=cymavis-mcp&utm_medium=agent`,
      reproduction:
        'Same renderer, bundled font, dimensions and phase. Browser engine versions can differ in rasterization. No audio, network API or hosted rendering service.',
    };
  } catch (e) {
    if (e instanceof InputError) throw e;
    const code = (e as NodeJS.ErrnoException).code;
    throw new InputError(
      code === 'EEXIST'
        ? 'Output already exists; it was not overwritten.'
        : `Local PNG rendering failed${code ? ` (${code})` : ''}. Check the browser installation and output permissions.`,
    );
  } finally {
    busy = false;
    // Recursive cleanup is limited to the fresh task-owned directory immediately under OS temp.
    if (dirname(resolve(temp)) === tempRoot && basename(temp).startsWith('cymavis-lineup-')) {
      try {
        rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      } catch {
        /* browser may still be releasing its profile */
      }
    }
  }
}
