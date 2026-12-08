import { buildRelicName, getLayerForRow } from './layers.ts';
import {
  LIFT_COLUMN,
  MINE_COLUMNS,
  type Coord,
  type MineState,
  type RevealedTile,
  type SignDirection,
  type SignRecord,
  type SignSubject,
  type TileOutcome,
} from './types.ts';

export type GeneratedTile = {
  outcome: TileOutcome;
  gems: number;
  relicId?: string;
  relicName?: string;
};

/**
 * Deterministic 32-bit coordinate hash using FNV-1a followed by SplitMix32 finalizer.
 * Never exposed to clients when paired with the server's secretSeed.
 */
export function hashCoord(secretSeed: string, row: number, col: number): number {
  const input = `${secretSeed}:${row}:${col}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h = (h + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function generateTileFromSeed(
  secretSeed: string,
  row: number,
  col: number
): GeneratedTile {
  if (row < 0 || col < 0 || col >= MINE_COLUMNS) {
    throw new Error(`Coordinate out of bounds: (${row}, ${col})`);
  }
  if (row === 0 && col === LIFT_COLUMN) {
    return { outcome: 'lift', gems: 0 };
  }

  const layer = getLayerForRow(row);
  const hash = hashCoord(secretSeed, row, col);
  const secondaryHash = hashCoord(`${secretSeed}:detail`, row, col);

  const w = layer.weights;
  const totalWeight = w.empty + w.gems + w.relic + w.gas + w.cave_in;
  const roll = hash % totalWeight;

  let cursor = w.empty;
  if (roll < cursor) {
    return { outcome: 'empty', gems: 0 };
  }
  cursor += w.gems;
  if (roll < cursor) {
    const span = layer.gemMax - layer.gemMin + 1;
    const gems = layer.gemMin + (secondaryHash % span);
    return { outcome: 'gems', gems };
  }
  cursor += w.relic;
  if (roll < cursor) {
    const relicName = buildRelicName(secondaryHash);
    const relicId = `relic-${row}-${col}-${(secondaryHash & 0xffff).toString(16)}`;
    return {
      outcome: 'relic',
      gems: layer.gemMin + 1,
      relicId,
      relicName,
    };
  }
  cursor += w.gas;
  if (roll < cursor) {
    return { outcome: 'gas', gems: 0 };
  }
  return { outcome: 'cave_in', gems: 0 };
}

function outcomeToSignSubject(outcome: TileOutcome): SignSubject {
  if (outcome === 'gems' || outcome === 'relic') return 'Gems';
  if (outcome === 'gas' || outcome === 'cave_in') return 'Danger';
  return 'Nothing';
}

export function coordKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function createStarterMine(
  secretSeed: string,
  dayKey: string
): MineState {
  const starterCoords: Coord[] = [
    { row: 0, col: 4 }, // lift entrance
    { row: 1, col: 4 },
    { row: 2, col: 3 },
    { row: 2, col: 4 },
    { row: 2, col: 5 },
    { row: 3, col: 2 },
    { row: 3, col: 3 },
    { row: 3, col: 5 },
  ];

  const tiles: Record<string, RevealedTile> = {};
  for (const coord of starterCoords) {
    const isLift = coord.row === 0 && coord.col === LIFT_COLUMN;
    tiles[coordKey(coord.row, coord.col)] = {
      row: coord.row,
      col: coord.col,
      outcome: isLift ? 'lift' : 'empty',
      gems: 0,
      dugById: 'foreman',
      dugByName: 'Foreman',
      dugAtDay: dayKey,
      walkCount: 0,
    };
  }

  // Place truthful Foreman signs pointing at unrevealed adjacent tiles from the starter drift
  const foremanSpots: Array<{
    pos: Coord;
    direction: SignDirection;
    target: Coord;
  }> = [
    { pos: { row: 2, col: 3 }, direction: 'left', target: { row: 2, col: 2 } },
    { pos: { row: 3, col: 2 }, direction: 'below', target: { row: 4, col: 2 } },
    { pos: { row: 3, col: 5 }, direction: 'right', target: { row: 3, col: 6 } },
  ];

  const signs: Record<string, SignRecord> = {};
  foremanSpots.forEach((spot, index) => {
    const targetGen = generateTileFromSeed(
      secretSeed,
      spot.target.row,
      spot.target.col
    );
    const id = `foreman-sign-${index + 1}`;
    signs[id] = {
      id,
      row: spot.pos.row,
      col: spot.pos.col,
      subject: outcomeToSignSubject(targetGen.outcome),
      direction: spot.direction,
      authorId: 'foreman',
      authorName: 'Foreman',
      isForeman: true,
      createdAtDay: dayKey,
      guidedCount: 0,
      fooledCount: 0,
    };
  });

  return {
    secretSeed,
    maxDepth: 3,
    unlockedLayer: 0,
    paused: false,
    tiles,
    signs,
    relics: [],
    totalExpeditions: 0,
  };
}
