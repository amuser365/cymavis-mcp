/** Fluid Lab v1: unit periodic square, fixed model time, passive two-colour dye. */
export const FLUID_DT = 1 / 60;
export const FLUID_VERSION = 'mac-periodic-v1';
export type FluidPreset = 'still' | 'streams' | 'meeting' | 'turn';
export type FluidView = 'ink' | 'curl' | 'arrows';
export type FluidPalette = 'lagoon' | 'ember' | 'iris' | 'custom';
export type FluidLook = 'glow' | 'silk';
export interface FluidSettings {
  viscosity: number;
  force: number;
  radius: number;
  trail: number;
  palette: FluidPalette;
  colours: [string, string];
  ink: number;
  exposure: number;
  look: FluidLook;
  view: FluidView;
  supply: boolean;
}
export const FLUID_DEFAULTS: FluidSettings = {
  viscosity: 0.00012,
  force: 1,
  radius: 0.045,
  trail: 16,
  palette: 'lagoon',
  colours: ['#51dddf', '#eab977'],
  ink: 1.6,
  exposure: 1.3,
  look: 'glow',
  view: 'ink',
  supply: true,
};
export const FLUID_PALETTES: Record<Exclude<FluidPalette, 'custom'>, [string, string]> = {
  lagoon: ['#51dddf', '#eab977'],
  ember: ['#ff8966', '#b6a8fa'],
  iris: ['#b4a0ff', '#84e4b2'],
};
export interface FluidPush {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  colour: number;
  dye: number;
}
export const fluidClamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const fluidHex = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
export function fluidColours(s: Pick<FluidSettings, 'palette' | 'colours'>): [string, string] {
  if (s.palette !== 'custom') return [...(FLUID_PALETTES[s.palette] ?? FLUID_PALETTES.lagoon)];
  return [fluidHex(s.colours?.[0], '#51dddf'), fluidHex(s.colours?.[1], '#eab977')];
}
export function fluidSettings(s: Partial<FluidSettings>): FluidSettings {
  const bounded = (v: unknown, lo: number, hi: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? fluidClamp(v, lo, hi) : fallback;
  return {
    viscosity: bounded(s.viscosity, 0, 0.003, FLUID_DEFAULTS.viscosity),
    force: bounded(s.force, 0.2, 2, 1),
    radius: bounded(s.radius, 0.02, 0.1, 0.045),
    trail: bounded(s.trail, 2, 40, 16),
    palette: s.palette === 'ember' || s.palette === 'iris' || s.palette === 'custom' ? s.palette : 'lagoon',
    colours: [fluidHex(s.colours?.[0], '#51dddf'), fluidHex(s.colours?.[1], '#eab977')],
    ink: bounded(s.ink, 0.5, 3, 1.6),
    exposure: bounded(s.exposure, 0.5, 2.5, 1.3),
    look: s.look === 'silk' ? 'silk' : 'glow',
    view: s.view === 'curl' || s.view === 'arrows' ? s.view : 'ink',
    supply: s.supply ?? true,
  };
}
/** Preset drivers are forces per model second; appearance does not depend on display fps. */
export function fluidDrivers(preset: FluidPreset, time: number, s: FluidSettings): FluidPush[] {
  if (!s.supply || preset === 'turn' || preset === 'still') return [];
  const a = time * 0.65;
  const positions =
    preset === 'meeting'
      ? [
          [0.22, 0.43, 1, 0.2],
          [0.78, 0.57, -1, -0.2],
        ]
      : [
          [0.28, 0.3, 0.65, 1],
          [0.72, 0.7, -0.65, -1],
        ];
  return positions.map(([x, y, dx, dy], colour) => ({
    x: x + 0.025 * Math.sin(a + colour * Math.PI),
    y,
    dx: dx * s.force * FLUID_DT * 0.9,
    dy: dy * s.force * FLUID_DT * 0.9,
    radius: s.radius,
    colour,
    dye: 1.8 * FLUID_DT * s.ink,
  }));
}
/** Pointer displacement is an impulse, bounded independently of event rate. */
export function fluidPointerPush(
  x: number,
  y: number,
  dx: number,
  dy: number,
  s: FluidSettings,
  colour: number,
): FluidPush {
  const scale = Math.min(1, 0.08 / Math.max(Math.hypot(dx, dy), 0.00001));
  return {
    x: fluidClamp(x, 0, 1),
    y: fluidClamp(y, 0, 1),
    dx: dx * scale * s.force * 4,
    dy: dy * scale * s.force * 4,
    radius: s.radius,
    colour: colour ? 1 : 0,
    dye: 0.32 * s.ink,
  };
}
/** Add fresh tracer only; keep every face velocity and the current model time intact. */
export function fluidRefill(preset: FluidPreset, s: FluidSettings): FluidPush[] {
  const points =
    preset === 'turn'
      ? [
          [0.35, 0.5],
          [0.65, 0.5],
        ]
      : preset === 'meeting'
        ? [
            [0.22, 0.43],
            [0.78, 0.57],
          ]
        : [
            [0.28, 0.3],
            [0.72, 0.7],
          ];
  return points.map(([x, y], colour) => ({ x, y, dx: 0, dy: 0, radius: s.radius * 1.2, colour, dye: 0.8 * s.ink }));
}
