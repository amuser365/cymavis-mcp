// Rock Balancing — agent contract v1.0 (RB2-F6). The shared request/reply shapes, limits, input
// checks and the recipe fingerprint used by every agent function. Pure: no React, Next, DOM, audio,
// storage or network. A runtime (pause, signal, clock) is passed beside the JSON, never inside it.
//
// The contract version is separate from the recipe version (v3). `status: 'ok'` means the call
// worked, not that a piece stands: the physics grade is always its own field.

import { ENGINE, PHYSICS } from '../physics';
import { RECIPE_VERSION, SHAPE_VERSION, type StoneBalanceRecipe } from '../recipe';

export const CONTRACT_VERSION = '1.0' as const;

export type ReplyStatus = 'ok' | 'invalid-input' | 'not-found' | 'conflict' | 'limit-exceeded' | 'timeout' | 'cancelled' | 'error';

/** A machine-readable code (stable), optionally about one stone or one edit operation. Text in `detail` is an English hint only. */
export interface Diagnostic {
  code: string;
  stoneId?: string;
  opIndex?: number;
  detail?: string;
}

export interface ReplyMeta {
  engineVersion: string;
  physicsVersion: string;
  recipeVersion: number;
}

export interface Reply<T> {
  contractVersion: typeof CONTRACT_VERSION;
  status: ReplyStatus;
  data?: T;
  diagnostics: Diagnostic[];
  meta: ReplyMeta;
}

/** Outside the JSON: how long-running calls yield, stop and tell time. All optional. */
export interface AgentRuntime {
  /** Awaited between slices of engine work (default: setImmediate in Node, else setTimeout 0). */
  pause?: () => Promise<void>;
  signal?: AbortSignal;
  /** Milliseconds, monotonic (default Date.now). */
  now?: () => number;
}

export const META: ReplyMeta = { engineVersion: ENGINE, physicsVersion: PHYSICS.id, recipeVersion: RECIPE_VERSION };

/** Every limit the contract enforces (getCapabilities reports these same values). */
export const LIMITS = {
  /** Serialized request (UTF-8 JSON). Measured: the largest preset recipe is 5.7 KB, 8 objects × 46 points ≈ 8 KB. */
  maxRequestBytes: 65536,
  maxDepth: 8,
  /** Longest array anywhere in a request (an outline has at most 48 points). */
  maxArrayLength: 64,
  /** Most fields in one object. */
  maxObjectFields: 64,
  maxStringLength: 200,
  /** Tools keep 8 (as in cymavis-mcp 0.7.0): the check must finish within verifyTimeoutMs. The page allows more. */
  maxStones: 8,
  maxOperations: 16,
  /** Official check deadline (ms): a check not finished by then is reported as a timeout, never as a pass. */
  verifyTimeoutMs: 5000,
  /** One physics request at a time per local runner; a second one is refused (no queue). */
  concurrentPhysics: 1,
} as const;

export function reply<T>(status: ReplyStatus, data?: T, diagnostics: Diagnostic[] = []): Reply<T> {
  return { contractVersion: CONTRACT_VERSION, status, ...(data === undefined ? {} : { data }), diagnostics, meta: { ...META } };
}

export const fail = (status: Exclude<ReplyStatus, 'ok'>, code: string, extra: Omit<Diagnostic, 'code'> = {}): Reply<never> => reply<never>(status, undefined, [{ code, ...extra }]);

/** Thrown inside a call to end it with a reply (never shown to a caller as an exception). */
export class ContractError extends Error {
  readonly status: Exclude<ReplyStatus, 'ok'>;
  readonly diagnostic: Diagnostic;
  constructor(status: Exclude<ReplyStatus, 'ok'>, diagnostic: Diagnostic) {
    super(diagnostic.code);
    this.status = status;
    this.diagnostic = diagnostic;
  }
}

/**
 * Run a call: input limits first, then `fn`. A ContractError becomes its reply; anything else is an
 * 'error' reply with no message, stack, path or environment detail.
 */
export async function guarded<T>(input: unknown, fn: () => Promise<Reply<T>> | Reply<T>): Promise<Reply<T>> {
  try {
    checkJsonInput(input);
    return await fn();
  } catch (err) {
    if (err instanceof ContractError) return reply<T>(err.status, undefined, [err.diagnostic]);
    return fail('error', 'internal-error');
  }
}

// ── Input shape checks ──────────────────────────────────────────────────────────────────────────

const invalid = (code: string, extra: Omit<Diagnostic, 'code'> = {}) => new ContractError('invalid-input', { code, ...extra });

/**
 * The request is plain JSON data within the limits: objects, arrays, strings, booleans, null and
 * finite numbers only; no cycles; size, depth, array length and string length bounded. Runs before
 * anything else, so a bad request never reaches the recipe check or the engine.
 */
export function checkJsonInput(input: unknown): void {
  const seen = new Set<object>();
  const walk = (v: unknown, depth: number): void => {
    if (v === null || typeof v === 'boolean') return;
    if (typeof v === 'number') { if (!Number.isFinite(v)) throw invalid('non-finite-number'); return; }
    if (typeof v === 'string') { if (v.length > LIMITS.maxStringLength) throw new ContractError('limit-exceeded', { code: 'string-too-long' }); return; }
    if (typeof v !== 'object') throw invalid('not-json');
    if (depth > LIMITS.maxDepth) throw new ContractError('limit-exceeded', { code: 'too-deep' });
    if (seen.has(v)) throw invalid('not-json');
    seen.add(v);
    if (Array.isArray(v)) {
      if (v.length > LIMITS.maxArrayLength) throw new ContractError('limit-exceeded', { code: 'array-too-long' });
      for (const x of v) walk(x, depth + 1);
    } else {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) throw invalid('not-json');
      if (Object.keys(v).length > LIMITS.maxObjectFields) throw new ContractError('limit-exceeded', { code: 'too-many-fields' });
      for (const x of Object.values(v)) walk(x, depth + 1);
    }
    seen.delete(v);
  };
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw invalid('request-not-object');
  walk(input, 1);
  if (utf8Length(JSON.stringify(input)) > LIMITS.maxRequestBytes) throw new ContractError('limit-exceeded', { code: 'request-too-large' });
}

function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i += 1; } else n += 3;
  }
  return n;
}

/** Request fields are strict: an unknown field is refused (a typo must not be silently ignored). */
export function onlyFields(obj: Record<string, unknown>, allowed: readonly string[], where: string, extra: Omit<Diagnostic, 'code'> = {}): void {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) throw invalid('unknown-field', { ...extra, detail: `${where}.${k}` });
}

export function asObject(v: unknown, where: string, extra: Omit<Diagnostic, 'code'> = {}): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw invalid('expected-object', { ...extra, detail: where });
  return v as Record<string, unknown>;
}

export function asString(v: unknown, where: string, extra: Omit<Diagnostic, 'code'> = {}): string {
  if (typeof v !== 'string' || v.length === 0) throw invalid('expected-string', { ...extra, detail: where });
  return v;
}

export function asNumber(v: unknown, where: string, lo: number, hi: number, extra: Omit<Diagnostic, 'code'> = {}): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw invalid('expected-number', { ...extra, detail: where });
  if (v < lo || v > hi) throw invalid('out-of-range', { ...extra, detail: `${where} ∉ [${lo}, ${hi}]` });
  return v;
}

export function asBoolean(v: unknown, where: string, extra: Omit<Diagnostic, 'code'> = {}): boolean {
  if (typeof v !== 'boolean') throw invalid('expected-boolean', { ...extra, detail: where });
  return v;
}

export const STONE_ID = /^[a-z0-9-]{1,16}$/;
export function asStoneId(v: unknown, where: string, extra: Omit<Diagnostic, 'code'> = {}): string {
  if (typeof v !== 'string' || !STONE_ID.test(v)) throw invalid('bad-stone-id', { ...extra, detail: where });
  return v;
}

export { invalid as invalidInput };

// ── Fingerprint ─────────────────────────────────────────────────────────────────────────────────

/**
 * Deterministic text of a normalized recipe (or draft): fixed key order, numbers as JSON writes
 * them. Two recipes with the same fingerprint describe the same scene; it is for refusing stale
 * edits and suggestions, not a security signature.
 */
export function canonicalRecipe(r: Pick<StoneBalanceRecipe, 'stones' | 'title'>): string {
  const stones = r.stones.map((s) => [s.id, s.kind, s.material, s.fixed, s.asset ? [s.asset.id, s.asset.version, s.asset.scale, s.asset.mirror] : null, s.x, s.y, s.angle, s.vertices]);
  return JSON.stringify(['cymavis.stone-balance', RECIPE_VERSION, SHAPE_VERSION, r.title ?? null, stones]);
}

/** FNV-1a 64-bit over the canonical text (UTF-16 code units), as `sbf1-` + 16 hex digits. */
export function fingerprintOf(r: Pick<StoneBalanceRecipe, 'stones' | 'title'>): string {
  const text = canonicalRecipe(r);
  let h = BigInt('0xcbf29ce484222325');
  const prime = BigInt('0x100000001b3');
  const mask = BigInt('0xffffffffffffffff');
  for (let i = 0; i < text.length; i += 1) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return `sbf1-${h.toString(16).padStart(16, '0')}`;
}

// ── Localized text (optional presentation layer) ───────────────────────────────────────────────

/** Short KO/EN sentences for codes. Codes not listed here are still valid and kept as they are. */
export const DIAGNOSTIC_TEXT: Record<string, { ko: string; en: string }> = {
  'unknown-field': { ko: '알 수 없는 필드가 있어요.', en: 'The request has a field this contract does not know.' },
  'non-finite-number': { ko: '숫자가 유한하지 않아요(NaN·Infinity).', en: 'A number is not finite (NaN or Infinity).' },
  'request-too-large': { ko: '요청이 너무 커요.', en: 'The request is too large.' },
  'stale-fingerprint': { ko: '장면이 바뀌어 이 요청을 적용할 수 없어요.', en: 'The scene has changed since; this request no longer applies.' },
  'engine-busy': { ko: '다른 물리 계산이 진행 중이에요.', en: 'Another physics request is running.' },
  'not-a-recipe': { ko: '공식 검사에는 물체 2개 이상, 고정하지 않은 물체 1개 이상이 필요해요.', en: 'The official check needs at least two objects, at least one of them loose.' },
  'already-holds': { ko: '이미 작은 흔들림도 견디는 자리예요. 움직이지 않았어요.', en: 'It already holds through the nudge test; nothing was moved.' },
  'fixed': { ko: '고정한 받침돌은 옮기기를 추천하지 않아요.', en: 'A fixed stone is never suggested a new place.' },
  'unsupported': { ko: '지원하지 않는 기능이에요.', en: 'Not supported.' },
  'overlap': { ko: '다른 물체와 겹쳐요.', en: 'It overlaps another object.' },
  'out-of-bounds': { ko: '작업대 범위를 벗어나요.', en: 'It leaves the work area.' },
  'fixed-off-floor': { ko: '바닥에 닿은 물체만 고정할 수 있어요.', en: 'Only an object resting on the floor can be fixed.' },
  'all-fixed': { ko: '고정하지 않은 물체가 하나는 있어야 해요.', en: 'At least one object must stay loose.' },
  'timeout': { ko: '시간 안에 끝내지 못했어요(결과 없음).', en: 'Not finished in time (no result).' },
  'cancelled': { ko: '취소했어요(결과 없음).', en: 'Cancelled (no result).' },
};

export function describeDiagnostic(code: string, lang: 'ko' | 'en'): string | null {
  return DIAGNOSTIC_TEXT[code]?.[lang] ?? null;
}
