// Bundles the server and the CymaVis site modules it reuses into one file.
// The SDK and zod stay as npm dependencies.
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, chmodSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
copyFileSync(new URL('../public/rock-balancing/LICENSE.txt', import.meta.url), new URL('./dist/PHOTO-LICENSE.txt', import.meta.url));
copyFileSync(
  new URL('../public/fonts/lightstick/OFL.txt', import.meta.url),
  new URL('./dist/FONT-LICENSE.txt', import.meta.url),
);

// cymavis_fluid_preview: the website's fluid solver and its shaders.
await build({
  entryPoints: ['src/fluid-render-entry.ts'],
  outfile: 'dist/fluid-runner.js',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'chrome110',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
});

// cymavis_rock_preview: the website's stone renderer, with its photo loader swapped for one that takes embedded pictures.
await build({
  entryPoints: ['src/rock-render-entry.ts'],
  outfile: 'dist/rock-runner.js',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'chrome110',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'embedded-photos',
      setup(b) {
        b.onResolve({ filter: /^\.\/naturalImages$/ }, () => ({ path: fileURLToPath(new URL('./src/rock-photos.ts', import.meta.url)) }));
      },
    },
  ],
  legalComments: 'none',
  logLevel: 'warning',
});
// The small (160 px) photos, keyed by the full photo's path: the renderer draws either at the same size in the scene.
const photoDir = new URL('../public/rock-balancing/natural/', import.meta.url);
writeFileSync(
  'dist/rock-photos.json',
  JSON.stringify(
    Object.fromEntries(
      readdirSync(photoDir)
        .filter((f) => f.endsWith('-thumb.webp'))
        .map((f) => [`/rock-balancing/natural/${f.replace('-thumb', '')}`, readFileSync(new URL(f, photoDir)).toString('base64')]),
    ),
  ),
);

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  external: ['@modelcontextprotocol/sdk', 'zod', '@dimforge/rapier2d-deterministic-compat'],
  banner: { js: '#!/usr/bin/env node' },
  define: { __VERSION__: JSON.stringify(version) },
  legalComments: 'none',
  logLevel: 'warning',
});
chmodSync('dist/index.js', 0o755);
console.log(`built dist/index.js (v${version})`);
