// Runs a self-contained page once in an installed Chrome/Chromium/Edge, offline, and returns its DOM.
// Shared by artwork_render_png, cymavis_rock_preview and cymavis_fluid_preview. Nothing is downloaded and no host can be reached.
import { existsSync, lstatSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { InputError } from './tools';

const exec = promisify(execFile);

export function browserPath() {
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

/** Open `html` in a fresh temporary profile and return the page's DOM after its scripts ran. */
export async function dumpDom(executable: string, html: string, signal?: AbortSignal, { webgl = false } = {}): Promise<string> {
  const tempRoot = resolve(tmpdir());
  const temp = mkdtempSync(join(tempRoot, 'cymavis-lineup-'));
  try {
    const input = join(temp, 'render.html');
    writeFileSync(input, html);
    const { stdout } = await exec(
      executable,
      [
        '--headless',
        // Flat pictures need no GPU; the fluid solver needs WebGL2 (the GPU, or software rendering without one).
        ...(webgl ? ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu']),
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
      { timeout: webgl ? 90000 : 40000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, signal },
    );
    return stdout;
  } finally {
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
