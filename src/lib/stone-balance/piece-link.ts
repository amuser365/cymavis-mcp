// Rock Balancing piece links (J2): a whole piece in the address, /rock-balancing?workspace=1#piece=<code>, like the
// drone show's #show=. The part after # never reaches a server, and opening a link stores nothing and changes no original.
//
// The code holds what the recipe holds and nothing else: no grade (the page checks again when asked), no setting, no
// camera. Numbers are whole steps of the recipe's own grid (0.1 mm, 0.1 mrad), so a piece comes back exactly. A natural
// object is stored by name and rebuilt from its asset; a shaped stone keeps its outline.
//   1~<title, base64url UTF-8>~<stone>~<stone>…
//   natural: id.n.asset.version.scale.mirror.x.y.angle.fixed      shaped: id.kind.material.outline.x.y.angle.fixed
import { hasLink } from '../agent-studio';
import { MAX_STONES, naturalStone, recipe, validateRecipe, type Material, type StoneBalanceRecipe, type StoneSpec } from './recipe';
import type { StoneKind, Vec } from './geometry';

const VERSION = '1';
const GRID = 1e4;
/** Longer than any piece needs (a shaped stone takes up to about 330 characters); refused before any work is done. */
const MAX_CODE = MAX_STONES * 340 + 400;

const zig = (v: number) => { const n = Math.round(v * GRID); return (n < 0 ? -2 * n - 1 : 2 * n).toString(36); };
function zag(s: string): number {
  if (!/^[0-9a-z]{1,6}$/.test(s)) throw new Error('number');
  const n = parseInt(s, 36);
  return (n % 2 ? -(n + 1) / 2 : n / 2) / GRID || 0; // never -0
}
const flag = (s: string) => { if (s !== '0' && s !== '1') throw new Error('flag'); return s === '1'; };

function toB64(text: string): string {
  let bin = '';
  new TextEncoder().encode(text).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const fromB64 = (s: string) =>
  new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

const stoneCode = (s: StoneSpec) => [
  s.id,
  ...(s.asset
    ? ['n', s.asset.id, s.asset.version, zig(s.asset.scale), s.asset.mirror ? 1 : 0]
    : [s.kind, s.material, s.vertices.map(([x, y]) => zig(x).padStart(3, '0') + zig(y).padStart(3, '0')).join('')]),
  zig(s.x), zig(s.y), zig(s.angle), s.fixed ? 1 : 0,
].join('.');

function readStone(code: string): StoneSpec {
  const f = code.split('.');
  const pose = (at: number) => {
    if (f.length !== at + 4) throw new Error('fields');
    return { x: zag(f[at]), y: zag(f[at + 1]), angle: zag(f[at + 2]), fixed: flag(f[at + 3]) };
  };
  if (f[1] === 'n') {
    const stone = naturalStone(f[0], { id: f[2], version: Number(f[3]), scale: zag(f[4]), mirror: flag(f[5]) });
    if (!stone) throw new Error('asset');
    return { ...stone, ...pose(6) };
  }
  if (!/^([0-9a-z]{6}){3,48}$/.test(f[3] ?? '')) throw new Error('outline');
  const vertices = f[3].match(/.{6}/g)!.map((p): Vec => [zag(p.slice(0, 3)), zag(p.slice(3))]);
  return { id: f[0], kind: f[1] as StoneKind, material: f[2] as Material, vertices, ...pose(4) };
}

/** Reads a code through the recipe's strict check. Null for anything that is not a whole, valid piece. */
export function decodePiece(code: string): StoneBalanceRecipe | null {
  try {
    if (code.length > MAX_CODE) return null;
    const [version, title, ...stones] = code.split('~');
    if (version !== VERSION) return null;
    // A title is shown as plain text; one that carries a link or control characters is dropped (as in Agent Studio).
    const name = fromB64(title).trim();
    const v = validateRecipe(recipe(stones.map(readStone), hasLink(name) || /[\u0000-\u001f\u007f]/.test(name) ? undefined : name));
    return v.ok ? v.recipe : null;
  } catch {
    return null;
  }
}

/** The code of a piece, or null when it cannot be given back exactly (fewer than two stones, off the grid). */
export function encodePiece(stones: StoneSpec[], title = ''): string | null {
  const v = validateRecipe(recipe(stones));
  if (!v.ok) return null;
  const code = [VERSION, toB64(title), ...v.recipe.stones.map(stoneCode)].join('~');
  const back = decodePiece(code);
  return back && JSON.stringify(back.stones) === JSON.stringify(v.recipe.stones) ? code : null;
}

/** The piece code in an address's hash, or null when there is none. */
export const pieceInHash = (hash: string): string | null => /^#piece=(.*)$/.exec(hash)?.[1] ?? null;

/** The link that opens a piece in the workspace. */
export const pieceLink = (code: string, locale: 'en' | 'ko' = 'en') =>
  `https://cymavis.com${locale === 'ko' ? '/ko' : ''}/rock-balancing?workspace=1#piece=${code}`;
