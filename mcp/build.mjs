// Bundles the server and the CymaVis site modules it reuses into one file.
// The SDK and zod stay as npm dependencies.
import { build } from 'esbuild';
import { readFileSync, chmodSync, copyFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/render-entry.ts'],
  outfile: 'dist/artwork-runner.js',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'chrome110',
  minify: true,
  define: {
    __ARTWORK_FONT__: JSON.stringify(
      readFileSync(
        new URL('../public/fonts/lightstick/cymavis-lightstick-bold-ks2350-v1.woff2', import.meta.url),
      ).toString('base64'),
    ),
  },
  legalComments: 'none',
  logLevel: 'warning',
});
copyFileSync(
  new URL('../public/fonts/lightstick/OFL.txt', import.meta.url),
  new URL('./dist/FONT-LICENSE.txt', import.meta.url),
);

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  external: ['@modelcontextprotocol/sdk', 'zod'],
  banner: { js: '#!/usr/bin/env node' },
  define: { __VERSION__: JSON.stringify(version) },
  legalComments: 'none',
  logLevel: 'warning',
});
chmodSync('dist/index.js', 0o755);
console.log(`built dist/index.js (v${version})`);
