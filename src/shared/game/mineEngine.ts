import { coordKey, type GeneratedTile } from './generator.ts';
import { getLayerForRow } from './layers.ts';
import {
  BASE_LAMP_OIL,
  LANTERN_BONUS_OIL,
  LIFT_COLUMN,
  LIFT_INTERVAL_ROWS,
  MINE_COLUMNS,
  type Coord,
  type EngineResult,
  type ExpeditionState,
  type MineState,
  type PlayerReputation,
  type PublicMineView,
  type ReputationLabel,
  type RevealedTile,
  type SignDirection,
  type SignRating,
  type SignRecord,
  type SignSubject,
  type TileOutcome,
} from './types.ts';

export { coordKey };

export function parseCoordKey(key: string): Coord | null {
  const parts = key.split(':');
  if (parts.length !== 2) return null;
  const row = Number(parts[0]);
  const col = Number(parts[1]);
  if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
  return { row, col };
}

export function isWithinMine(coord: Coord): boolean {
  return (
    Number.isInteger(coord.row) &&
    Number.isInteger(coord.col) &&
    coord.row >= 0 &&
    coord.col >= 0 &&
    coord.col < MINE_COLUMNS
  );
}

export function coordsEqual(a: Coord, b: Coord): boolean {
  return a.row === b.row && a.col === b.col;
}

export function isAdjacent(a: Coord, b: Coord): boolean {
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  return dr + dc === 1;
}

export function isHazardOutcome(outcome: TileOutcome): boolean {
  return outcome === 'gas' || outcome === 'cave_in';
}

export function getUnlockedLiftRows(maxDepth: number): number[] {
  const rows: number[] = [0];
  for (let r = LIFT_INTERVAL_ROWS; r <= maxDepth; r += LIFT_INTERVAL_ROWS) {
    rows.push(r);
  }
  return rows;
}

export function getDeepestUnlockedLiftRow(maxDepth: number): number {
  const rows = getUnlockedLiftRows(maxDepth);
  return rows[rows.length - 1] ?? 0;
}

export function isLiftStopCoord(coord: Coord, maxDepth: number): boolean {
  return (
    coord.col === LIFT_COLUMN &&
    coord.row >= 0 &&
    coord.row <= maxDepth &&
    coord.row % LIFT_INTERVAL_ROWS === 0
  );
}

export function getTile(
  mine: Pick<MineState, 'tiles'>,
  coord: Coord
): RevealedTile | undefined {
  return mine.tiles[coordKey(coord.row, coord.col)];
}

export function startExpedition(
  mine: Pick<MineState, 'maxDepth' | 'lanternCoord'>,
  playerId: string,
  dayKey: string,
  preferredLiftRow?: number
): ExpeditionState {
  const unlocked = getUnlockedLiftRows(mine.maxDepth);
  const startLiftRow =
    preferredLiftRow !== undefined && unlocked.includes(preferredLiftRow)
      ? preferredLiftRow
      : getDeepestUnlockedLiftRow(mine.maxDepth);

  const startPos: Coord = { row: startLiftRow, col: LIFT_COLUMN };
  const landedOnLantern =
    mine.lanternCoord !== undefined &&
    coordsEqual(startPos, mine.lanternCoord);

  const maxOil = BASE_LAMP_OIL + (landedOnLantern ? LANTERN_BONUS_OIL : 0);

  return {
    dayKey,
    playerId,
    startLiftRow,
    position: startPos,
    maxOil,
    oilRemaining: maxOil,
    path: [startPos],
    visitedKeys: [coordKey(startPos.row, startPos.col)],
    dayGems: 0,
    lanternBonusClaimed: landedOnLantern,
    status: 'exploring',
  };
}

export function rideLift(
  mine: Pick<MineState, 'maxDepth' | 'paused' | 'lanternCoord'>,
  expedition: ExpeditionState,
  targetLiftRow: number
): EngineResult<ExpeditionState> {
  if (mine.paused) {
    return { ok: false, code: 'MINE_PAUSED', message: 'The mine is paused by moderators.' };
  }
  if (expedition.status !== 'exploring') {
    return {
      ok: false,
      code: 'EXPEDITION_WRONG_PHASE',
      message: 'You have already dug today.',
    };
  }
  const unlocked = getUnlockedLiftRows(mine.maxDepth);
  if (!unlocked.includes(targetLiftRow)) {
    return {
      ok: false,
      code: 'LIFT_LOCKED',
      message: `Lift stop at row ${targetLiftRow} is not unlocked yet.`,
    };
  }
  const atStation =
    expedition.path.length <= 1 ||
    isLiftStopCoord(expedition.position, mine.maxDepth);
  if (!atStation) {
    return {
      ok: false,
      code: 'LIFT_NOT_AT_STATION',
      message: 'Return to a lift landing or switch stops before walking.',
    };
  }

  const nextPos: Coord = { row: targetLiftRow, col: LIFT_COLUMN };
  const nextKey = coordKey(nextPos.row, nextPos.col);
  const visitedKeys = expedition.visitedKeys.includes(nextKey)
    ? expedition.visitedKeys
    : [...expedition.visitedKeys, nextKey];

  let bonusOil = 0;
  let lanternBonusClaimed = expedition.lanternBonusClaimed;
  if (
    !lanternBonusClaimed &&
    mine.lanternCoord !== undefined &&
    coordsEqual(nextPos, mine.lanternCoord)
  ) {
    bonusOil = LANTERN_BONUS_OIL;
    lanternBonusClaimed = true;
  }

  const nextPath =
    expedition.path.length <= 1 ? [nextPos] : [...expedition.path, nextPos];

  return {
    ok: true,
    value: {
      ...expedition,
      startLiftRow:
        expedition.path.length <= 1 ? targetLiftRow : expedition.startLiftRow,
      position: nextPos,
      maxOil: expedition.maxOil + bonusOil,
      oilRemaining: expedition.oilRemaining + bonusOil,
      path: nextPath,
      visitedKeys,
      lanternBonusClaimed,
    },
  };
}

export function stepExpedition(
  mine: Pick<MineState, 'tiles' | 'paused' | 'lanternCoord'>,
  expedition: ExpeditionState,
  target: Coord
): EngineResult<ExpeditionState> {
  if (mine.paused) {
    return { ok: false, code: 'MINE_PAUSED', message: 'The mine is paused by moderators.' };
  }
  if (expedition.status !== 'exploring') {
    return {
      ok: false,
      code: 'EXPEDITION_WRONG_PHASE',
      message: 'You have already dug today.',
    };
  }
  if (!isWithinMine(target)) {
    return {
      ok: false,
      code: 'INVALID_COORD',
      message: 'Target coordinate is outside the mine.',
    };
  }
  if (!isAdjacent(expedition.position, target)) {
    return {
      ok: false,
      code: 'NOT_ADJACENT',
      message: 'You can only walk to an adjacent tunnel tile.',
    };
  }
  const tile = getTile(mine, target);
  if (!tile) {
    return {
      ok: false,
      code: 'TILE_UNREVEALED',
      message: 'That tile has not been dug yet.',
    };
  }
  if (expedition.oilRemaining < 1) {
    return {
      ok: false,
      code: 'OUT_OF_OIL',
      message: 'Out of lamp oil. Dig an adjacent tile from here.',
    };
  }

  const key = coordKey(target.row, target.col);
  const visitedKeys = expedition.visitedKeys.includes(key)
    ? expedition.visitedKeys
    : [...expedition.visitedKeys, key];

  let bonusOil = 0;
  let lanternBonusClaimed = expedition.lanternBonusClaimed;
  if (
    !lanternBonusClaimed &&
    mine.lanternCoord !== undefined &&
    coordsEqual(target, mine.lanternCoord)
  ) {
    bonusOil = LANTERN_BONUS_OIL;
    lanternBonusClaimed = true;
  }

  return {
    ok: true,
    value: {
      ...expedition,
      position: target,
      maxOil: expedition.maxOil + bonusOil,
      oilRemaining: expedition.oilRemaining - 1 + bonusOil,
      path: [...expedition.path, target],
      visitedKeys,
      lanternBonusClaimed,
    },
  };
}

/**
 * Finds the shortest walkable path across already-revealed tiles using BFS.
 * Respects remaining oil (and accounts for passing through a lantern tile if unvisited).
 */
export function findShortestPath(
  mine: Pick<MineState, 'tiles' | 'lanternCoord'>,
  from: Coord,
  to: Coord,
  maxSteps: number,
  lanternBonusAlreadyClaimed = false
): Coord[] | null {
  if (!isWithinMine(from) || !isWithinMine(to)) return null;
  if (!getTile(mine, to)) return null;
  if (coordsEqual(from, to)) return [];

  const startKey = coordKey(from.row, from.col);
  const goalKey = coordKey(to.row, to.col);

  const parent = new Map<string, string | null>();
  const dist = new Map<string, number>();
  const queue: Coord[] = [from];
  parent.set(startKey, null);
  dist.set(startKey, 0);

  const dirs: readonly Coord[] = [
    { row: -1, col: 0 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 1 },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentKey = coordKey(current.row, current.col);
    const currentDist = dist.get(currentKey) ?? 0;
    if (currentKey === goalKey) {
      const path: Coord[] = [];
      let cursor: string | null = goalKey;
      while (cursor !== null && cursor !== startKey) {
        const parsed = parseCoordKey(cursor);
        if (!parsed) break;
        path.push(parsed);
        cursor = parent.get(cursor) ?? null;
      }
      path.reverse();
      const hitsLantern =
        !lanternBonusAlreadyClaimed &&
        mine.lanternCoord !== undefined &&
        path.some((p) => coordsEqual(p, mine.lanternCoord!));
      const allowedSteps = maxSteps + (hitsLantern ? LANTERN_BONUS_OIL : 0);
      return path.length <= allowedSteps ? path : null;
    }

    const searchCap =
      maxSteps +
      (!lanternBonusAlreadyClaimed && mine.lanternCoord !== undefined
        ? LANTERN_BONUS_OIL
        : 0);
    if (currentDist >= searchCap) continue;

    for (const d of dirs) {
      const next: Coord = { row: current.row + d.row, col: current.col + d.col };
      if (!isWithinMine(next)) continue;
      const nextKey = coordKey(next.row, next.col);
      if (parent.has(nextKey)) continue;
      if (!getTile(mine, next)) continue;
      parent.set(nextKey, currentKey);
      dist.set(nextKey, currentDist + 1);
      queue.push(next);
    }
  }

  return null;
}

/**
 * Validates and replays a full walk path from the expedition's starting lift stop
 * before a dig, ensuring the server never trusts client-reported position or oil.
 */
export function validateWalkSequence(
  mine: Pick<MineState, 'tiles' | 'maxDepth' | 'paused' | 'lanternCoord'>,
  playerId: string,
  dayKey: string,
  startLiftRow: number,
  steps: readonly Coord[]
): EngineResult<ExpeditionState> {
  const unlocked = getUnlockedLiftRows(mine.maxDepth);
  if (!unlocked.includes(startLiftRow)) {
    return {
      ok: false,
      code: 'LIFT_LOCKED',
      message: `Lift stop at row ${startLiftRow} is not unlocked yet.`,
    };
  }
  let exp = startExpedition(mine, playerId, dayKey, startLiftRow);
  for (const step of steps) {
    if (
      isLiftStopCoord(step, mine.maxDepth) &&
      !isAdjacent(exp.position, step)
    ) {
      const liftRes = rideLift(mine, exp, step.row);
      if (!liftRes.ok) return liftRes;
      exp = liftRes.value;
    } else {
      const stepRes = stepExpedition(mine, exp, step);
      if (!stepRes.ok) return stepRes;
      exp = stepRes.value;
    }
  }
  return { ok: true, value: exp };
}

export type DigCommitResult = {
  mine: MineState;
  expedition: ExpeditionState;
  revealedTile: RevealedTile;
  creditedWalkTileKeys: string[];
  unlockedNewLiftRow: number | null;
};

export function applyDigOutcome(
  mine: MineState,
  expedition: ExpeditionState,
  target: Coord,
  generated: GeneratedTile,
  playerName: string
): EngineResult<DigCommitResult> {
  if (mine.paused) {
    return { ok: false, code: 'MINE_PAUSED', message: 'The mine is paused by moderators.' };
  }
  if (expedition.status !== 'exploring') {
    return {
      ok: false,
      code: 'ALREADY_DUG_TODAY',
      message: 'You have already dug a tile today.',
    };
  }
  if (!isWithinMine(target)) {
    return {
      ok: false,
      code: 'INVALID_COORD',
      message: 'Target coordinate is outside the mine.',
    };
  }
  if (!isAdjacent(expedition.position, target)) {
    return {
      ok: false,
      code: 'NOT_ADJACENT',
      message: 'You can only dig an unrevealed tile adjacent to your current spot.',
    };
  }
  const targetKey = coordKey(target.row, target.col);
  if (mine.tiles[targetKey]) {
    return {
      ok: false,
      code: 'TILE_ALREADY_REVEALED',
      message: 'Another miner already dug that tile! Pick another spot.',
    };
  }

  const nextTiles: Record<string, RevealedTile> = { ...mine.tiles };

  // Credit tunnel walks for distinct revealed tiles visited during this expedition
  const creditedWalkTileKeys: string[] = [];
  for (const key of expedition.visitedKeys) {
    const existing = nextTiles[key];
    if (existing && existing.dugById !== expedition.playerId) {
      nextTiles[key] = {
        ...existing,
        walkCount: existing.walkCount + 1,
      };
      creditedWalkTileKeys.push(key);
    }
  }

  const revealedTile: RevealedTile = {
    row: target.row,
    col: target.col,
    outcome: generated.outcome,
    gems: isHazardOutcome(generated.outcome) ? 0 : generated.gems,
    dugById: expedition.playerId,
    dugByName: playerName,
    dugAtDay: expedition.dayKey,
    walkCount: 0,
    ...(generated.relicId !== undefined ? { relicId: generated.relicId } : {}),
    ...(generated.relicName !== undefined
      ? { relicName: generated.relicName }
      : {}),
  };
  nextTiles[targetKey] = revealedTile;

  const newMaxDepth = Math.max(mine.maxDepth, target.row);
  let unlockedNewLiftRow: number | null = null;
  const previousDeepestLift = getDeepestUnlockedLiftRow(mine.maxDepth);
  const nextDeepestLift = getDeepestUnlockedLiftRow(newMaxDepth);

  if (nextDeepestLift > previousDeepestLift) {
    unlockedNewLiftRow = nextDeepestLift;
    const liftKey = coordKey(nextDeepestLift, LIFT_COLUMN);
    if (!nextTiles[liftKey]) {
      nextTiles[liftKey] = {
        row: nextDeepestLift,
        col: LIFT_COLUMN,
        outcome: 'lift',
        gems: 0,
        dugById: 'foreman',
        dugByName: 'Lift Shaft',
        dugAtDay: expedition.dayKey,
        walkCount: 0,
      };
    }
  }

  const nextRelics = [...mine.relics];
  if (
    generated.outcome === 'relic' &&
    generated.relicId !== undefined &&
    generated.relicName !== undefined
  ) {
    nextRelics.push({
      id: generated.relicId,
      name: generated.relicName,
      row: target.row,
      col: target.col,
      finderId: expedition.playerId,
      finderName: playerName,
      foundAtDay: expedition.dayKey,
      layerId: getLayerForRow(target.row).id,
    });
  }

  const hazard = isHazardOutcome(generated.outcome);
  const nextDayGems = hazard ? 0 : expedition.dayGems + revealedTile.gems;

  const nextMine: MineState = {
    ...mine,
    maxDepth: newMaxDepth,
    tiles: nextTiles,
    relics: nextRelics,
    totalExpeditions: mine.totalExpeditions + 1,
  };

  const nextExpedition: ExpeditionState = {
    ...expedition,
    dayGems: nextDayGems,
    digCoord: target,
    digOutcome: generated.outcome,
    status: 'dug_awaiting_sign',
    ...(generated.relicId !== undefined && generated.relicName !== undefined
      ? { relicFound: { id: generated.relicId, name: generated.relicName } }
      : {}),
  };

  return {
    ok: true,
    value: {
      mine: nextMine,
      expedition: nextExpedition,
      revealedTile,
      creditedWalkTileKeys,
      unlockedNewLiftRow,
    },
  };
}

export function formatSignText(
  subject: SignSubject,
  direction: SignDirection
): string {
  return `${subject} ${direction}`;
}

export function getSignTargetCoord(sign: Pick<SignRecord, 'row' | 'col' | 'direction'>): Coord {
  if (sign.direction === 'left') return { row: sign.row, col: sign.col - 1 };
  if (sign.direction === 'right') return { row: sign.row, col: sign.col + 1 };
  return { row: sign.row + 1, col: sign.col };
}

export function placeSign(
  mine: MineState,
  expedition: ExpeditionState,
  subject: SignSubject,
  direction: SignDirection,
  authorName: string,
  signId: string
): EngineResult<{ mine: MineState; expedition: ExpeditionState; sign: SignRecord }> {
  if (mine.paused) {
    return { ok: false, code: 'MINE_PAUSED', message: 'The mine is paused by moderators.' };
  }
  if (expedition.status !== 'dug_awaiting_sign') {
    return {
      ok: false,
      code: 'SIGN_NOT_ALLOWED',
      message:
        expedition.status === 'completed'
          ? 'You already left your sign for today.'
          : 'Dig one tile before leaving your sign.',
    };
  }

  const pos = expedition.position;
  const sign: SignRecord = {
    id: signId,
    row: pos.row,
    col: pos.col,
    subject,
    direction,
    authorId: expedition.playerId,
    authorName,
    isForeman: false,
    createdAtDay: expedition.dayKey,
    guidedCount: 0,
    fooledCount: 0,
  };

  const nextMine: MineState = {
    ...mine,
    signs: {
      ...mine.signs,
      [signId]: sign,
    },
  };

  const nextExpedition: ExpeditionState = {
    ...expedition,
    status: 'completed',
    signId,
  };

  return {
    ok: true,
    value: {
      mine: nextMine,
      expedition: nextExpedition,
      sign,
    },
  };
}

/**
 * A reader can mark a sign "Guided me" or "Fooled me" once, only after testing it:
 * 1) They are not the author,
 * 2) They haven't already rated this sign,
 * 3) The sign's pointed-to tile is revealed, AND the reader visited either the sign tile
 *    or the pointed-to tile (or just dug the pointed-to tile).
 */
function isSignArray(
  signs: Record<string, SignRecord> | readonly SignRecord[]
): signs is readonly SignRecord[] {
  return Array.isArray(signs);
}

export function canRateSign(
  mine: {
    tiles: Record<string, RevealedTile>;
    signs: Record<string, SignRecord> | readonly SignRecord[];
  },
  expedition: Pick<ExpeditionState, 'playerId' | 'visitedKeys' | 'digCoord'>,
  signId: string,
  alreadyRatedSignIds: readonly string[]
): EngineResult<SignRecord> {
  const sign = isSignArray(mine.signs)
    ? mine.signs.find((s) => s.id === signId)
    : mine.signs[signId];
  if (!sign || sign.removed) {
    return { ok: false, code: 'SIGN_NOT_FOUND', message: 'Sign not found.' };
  }
  if (sign.authorId === expedition.playerId) {
    return {
      ok: false,
      code: 'SIGN_OWN',
      message: 'You cannot rate your own sign.',
    };
  }
  if (alreadyRatedSignIds.includes(signId)) {
    return {
      ok: false,
      code: 'SIGN_ALREADY_RATED',
      message: 'You have already rated this sign.',
    };
  }

  const target = getSignTargetCoord(sign);
  if (!isWithinMine(target) || !getTile(mine, target)) {
    return {
      ok: false,
      code: 'SIGN_NOT_TESTED',
      message: 'Explore or dig the direction this sign points first.',
    };
  }

  const signKey = coordKey(sign.row, sign.col);
  const targetKey = coordKey(target.row, target.col);
  const dugTarget =
    expedition.digCoord !== undefined &&
    coordsEqual(expedition.digCoord, target);
  const visitedSignOrTarget =
    expedition.visitedKeys.includes(signKey) ||
    expedition.visitedKeys.includes(targetKey) ||
    dugTarget;

  if (!visitedSignOrTarget) {
    return {
      ok: false,
      code: 'SIGN_NOT_TESTED',
      message: 'Walk up to this sign and check where it points before rating.',
    };
  }

  return { ok: true, value: sign };
}

export function rateSign(
  mine: MineState,
  expedition: Pick<ExpeditionState, 'playerId' | 'visitedKeys' | 'digCoord'>,
  signId: string,
  rating: SignRating,
  alreadyRatedSignIds: readonly string[]
): EngineResult<{ mine: MineState; sign: SignRecord }> {
  const check = canRateSign(mine, expedition, signId, alreadyRatedSignIds);
  if (!check.ok) return check;

  const existing = check.value;
  const updated: SignRecord = {
    ...existing,
    guidedCount: existing.guidedCount + (rating === 'guided' ? 1 : 0),
    fooledCount: existing.fooledCount + (rating === 'fooled' ? 1 : 0),
  };

  return {
    ok: true,
    value: {
      mine: {
        ...mine,
        signs: {
          ...mine.signs,
          [signId]: updated,
        },
      },
      sign: updated,
    },
  };
}

export function computeReputation(
  guidedCount: number,
  fooledCount: number
): PlayerReputation {
  const total = guidedCount + fooledCount;
  let label: ReputationLabel = 'Newcomer';
  if (total >= 3) {
    if (guidedCount >= fooledCount * 2) {
      label = 'Honest Guide';
    } else if (fooledCount > guidedCount) {
      label = 'Trickster';
    } else {
      label = 'Wildcard';
    }
  }
  return {
    guidedCount,
    fooledCount,
    label,
  };
}

export function toPublicMineView(mine: MineState): PublicMineView {
  const activeSigns = Object.values(mine.signs).filter((s) => !s.removed);
  return {
    maxDepth: mine.maxDepth,
    unlockedLayer: mine.unlockedLayer,
    paused: mine.paused,
    tiles: mine.tiles,
    signs: activeSigns,
    relics: mine.relics,
    unlockedLiftRows: getUnlockedLiftRows(mine.maxDepth),
    totalExpeditions: mine.totalExpeditions,
    ...(mine.lanternCoord !== undefined
      ? { lanternCoord: mine.lanternCoord }
      : {}),
  };
}
