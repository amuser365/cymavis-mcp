// Source-checkout preflight only: read-only registry checks; never publishes or prints credentials.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const registry = 'https://registry.npmjs.org/';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error('Run this check with: npm --prefix mcp run check:publish');
  process.exit(1);
}
function npm(...args) {
  return execFileSync(process.execPath, [npmCli, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  }).trim();
}
function fail(message) {
  console.error(message);
  process.exit(1);
}
let configured;
try { configured = npm('config', 'get', 'registry'); }
catch { fail('Could not read the npm registry setting. No publication was attempted.'); }
if (configured.replace(/\/$/, '') !== registry.replace(/\/$/, ''))
  fail(`Expected public registry ${registry}; review your registry setting. No publication was attempted.`);
let login;
try { login = npm('whoami', '--registry', registry, '--loglevel=error'); }
catch {
  fail(`npm authentication failed. No publication was attempted.\nRun npm login --auth-type=web --registry=${registry}\nComplete the browser sign-in/2FA, then run this check again. Do not paste tokens or codes into chat.`);
}
let metadata;
try { metadata = JSON.parse(npm('view', pkg.name, 'maintainers', 'versions', '--json', '--registry', registry)); }
catch { fail('Could not verify package maintainers and versions. No publication was attempted.'); }
const owners = (metadata.maintainers ?? []).map(m => typeof m === 'string' ? m.split(/\s/)[0] : m.name);
if (!owners.includes(login)) fail(`Signed in as ${login}; package maintainers: ${owners.join(', ')}. Sign in with a package maintainer account.`);
if ((metadata.versions ?? []).includes(pkg.version)) fail(`${pkg.name}@${pkg.version} is already published. Do not republish or overwrite it; check the installed release first.`);
console.log(`Ready: ${login} maintains ${pkg.name}; ${pkg.version} is unpublished; registry ${registry}`);
console.log('Read-only preflight passed. Package-specific token permissions and any publish-time 2FA challenge are checked by npm publish.');
