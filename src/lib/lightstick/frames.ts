export type AspectId = '9:16' | '1:1' | '16:9';

export const ASPECT_IDS: readonly AspectId[] = ['9:16', '1:1', '16:9'];

/**
 * One output shape. All sizes are logical units of that frame. Margins are chosen so the light
 * pitch is (nearly) the same across and down: the message mask assumes square cells, so letters
 * are not stretched. Every shape keeps to the same ~4,200–4,400 light budget.
 */
export interface FrameSpec {
  id: AspectId;
  width: number;
  height: number;
  zoneCols: number;
  zoneRows: number;
  dotsX: number;
  dotsY: number;
  side: number;
  top: number;
  bottom: number;
  aisle: number;
  /** Share of the crowd the message block may use. Wide frames have little height to spare. */
  blockWidth: number;
  blockHeight: number;
}

export const FRAME_SPECS: Record<AspectId, FrameSpec> = {
  '9:16': {
    id: '9:16',
    width: 1080,
    height: 1920,
    zoneCols: 5,
    zoneRows: 11,
    dotsX: 10,
    dotsY: 8,
    side: 34,
    top: 70,
    bottom: 60,
    aisle: 6,
    blockWidth: 0.9,
    blockHeight: 0.44,
  },
  '1:1': {
    id: '1:1',
    width: 1080,
    height: 1080,
    zoneCols: 6,
    zoneRows: 8,
    dotsX: 11,
    dotsY: 8,
    side: 38,
    top: 50,
    bottom: 44,
    aisle: 6,
    blockWidth: 0.9,
    blockHeight: 0.6,
  },
  '16:9': {
    id: '16:9',
    width: 1920,
    height: 1080,
    zoneCols: 8,
    zoneRows: 6,
    dotsX: 11,
    dotsY: 8,
    side: 44,
    top: 40,
    bottom: 34,
    aisle: 6,
    blockWidth: 0.9,
    blockHeight: 0.72,
  },
};

export const gridCols = (spec: FrameSpec) => spec.zoneCols * spec.dotsX;
export const gridRows = (spec: FrameSpec) => spec.zoneRows * spec.dotsY;

export function isAspectId(value: unknown): value is AspectId {
  return typeof value === 'string' && (ASPECT_IDS as readonly string[]).includes(value);
}
