export const MINE_COLUMNS = 9;
export const BASE_LAMP_OIL = 20;
export const LIFT_INTERVAL_ROWS = 10;
export const LIFT_COLUMN = 4;
export const LANTERN_BONUS_OIL = 6;

export type Coord = {
  row: number;
  col: number;
};

export type TileOutcome = 'empty' | 'gems' | 'relic' | 'gas' | 'cave_in' | 'lift';

export type RockLayerId = 0 | 1 | 2 | 3;

export type SignSubject = 'Gems' | 'Danger' | 'Nothing';
export type SignDirection = 'left' | 'right' | 'below';
export type SignRating = 'guided' | 'fooled';

export type ReputationLabel =
  | 'Newcomer'
  | 'Honest Guide'
  | 'Trickster'
  | 'Wildcard';

export type RevealedTile = {
  row: number;
  col: number;
  outcome: TileOutcome;
  gems: number;
  relicId?: string;
  relicName?: string;
  dugById: string;
  dugByName: string;
  dugAtDay: string;
  walkCount: number;
};

export type SignRecord = {
  id: string;
  row: number;
  col: number;
  subject: SignSubject;
  direction: SignDirection;
  authorId: string;
  authorName: string;
  isForeman: boolean;
  createdAtDay: string;
  guidedCount: number;
  fooledCount: number;
  removed?: boolean;
};

export type RelicEntry = {
  id: string;
  name: string;
  row: number;
  col: number;
  finderId: string;
  finderName: string;
  foundAtDay: string;
  layerId: RockLayerId;
};

export type MineState = {
  secretSeed: string;
  maxDepth: number;
  unlockedLayer: RockLayerId;
  paused: boolean;
  tiles: Record<string, RevealedTile>;
  signs: Record<string, SignRecord>;
  relics: RelicEntry[];
  lanternCoord?: Coord;
  totalExpeditions: number;
};

export type PublicMineView = {
  maxDepth: number;
  unlockedLayer: RockLayerId;
  paused: boolean;
  tiles: Record<string, RevealedTile>;
  signs: SignRecord[];
  relics: RelicEntry[];
  lanternCoord?: Coord;
  unlockedLiftRows: number[];
  totalExpeditions: number;
};

export type ExpeditionStatus = 'exploring' | 'dug_awaiting_sign' | 'completed';

export type ExpeditionState = {
  dayKey: string;
  playerId: string;
  startLiftRow: number;
  position: Coord;
  maxOil: number;
  oilRemaining: number;
  path: Coord[];
  visitedKeys: string[];
  dayGems: number;
  digCoord?: Coord;
  digOutcome?: TileOutcome;
  relicFound?: {
    id: string;
    name: string;
  };
  lanternBonusClaimed: boolean;
  status: ExpeditionStatus;
  signId?: string;
};

export type PlayerReputation = {
  guidedCount: number;
  fooledCount: number;
  label: ReputationLabel;
};

export type EngineErrorCode =
  | 'MINE_PAUSED'
  | 'INVALID_COORD'
  | 'NOT_ADJACENT'
  | 'TILE_UNREVEALED'
  | 'TILE_ALREADY_REVEALED'
  | 'OUT_OF_OIL'
  | 'LIFT_LOCKED'
  | 'LIFT_NOT_AT_STATION'
  | 'EXPEDITION_WRONG_PHASE'
  | 'ALREADY_DUG_TODAY'
  | 'SIGN_NOT_ALLOWED'
  | 'SIGN_NOT_FOUND'
  | 'SIGN_OWN'
  | 'SIGN_NOT_TESTED'
  | 'SIGN_ALREADY_RATED';

export type EngineResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: EngineErrorCode; message: string };
