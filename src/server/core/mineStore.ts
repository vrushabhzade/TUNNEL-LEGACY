import { createHash, randomBytes } from 'node:crypto';
import type { ZMember, ZRangeOptions } from '@devvit/redis';
import {
  applyDigOutcome,
  computeReputation,
  coordKey,
  createStarterMine,
  findShortestPath,
  formatSignText,
  generateTileFromSeed,
  getLayerForRow,
  getUnlockedLiftRows,
  isHazardOutcome,
  parseCoordKey,
  placeSign,
  rateSign,
  ROCK_LAYERS,
  startExpedition,
  toPublicMineView,
  validateWalkSequence,
  type Coord,
  type ExpeditionState,
  type MineState,
  type PlayerReputation,
  type RelicEntry,
  type RevealedTile,
  type RockLayerId,
  type SignDirection,
  type SignRating,
  type SignRecord,
  type SignSubject,
} from '../../shared/game/index.ts';
import type {
  DigResponse,
  LanternVoteCandidate,
  LanternVoteSummary,
  MineSnapshotResponse,
  PlaceSignResponse,
  PreviewSummaryResponse,
  RateSignResponse,
  SignFeedbackItem,
  SnapshotActionResponse,
  WeeklyGoalSummary,
} from '../../shared/api.ts';

export type TxLike = {
  multi(): Promise<void>;
  exec(): Promise<unknown[]>;
  discard(): Promise<void>;
  hSet(
    key: string,
    fieldValues: { [field: string]: string }
  ): Promise<unknown>;
  hIncrBy(key: string, field: string, value: number): Promise<unknown>;
  zAdd(key: string, ...members: ZMember[]): Promise<unknown>;
};

export type RedisLike = {
  watch(...keys: string[]): Promise<TxLike>;
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<string>;
  del(...keys: string[]): Promise<void>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hSet(
    key: string,
    fieldValues: { [field: string]: string }
  ): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  hLen(key: string): Promise<number>;
  hDel(key: string, fields: string[]): Promise<number>;
  zAdd(key: string, ...members: ZMember[]): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: ZRangeOptions
  ): Promise<{ member: string; score: number }[]>;
};

export const REDIS_KEYS = {
  meta: 'tl:mine:meta',
  tiles: 'tl:mine:tiles',
  signs: 'tl:mine:signs',
  signIds: 'tl:mine:sign_ids',
  relics: 'tl:mine:relics',
  anonIds: 'tl:mine:anon_ids',
  pubToUser: 'tl:mine:pub_to_user',
  dailyPosts: 'tl:mine:daily_posts',
  dayExp: (dayKey: string) => `tl:day:${dayKey}:exp`,
  weekGoal: (weekKey: string) => `tl:week:${weekKey}:goal`,
  lanternTallies: (dayKey: string) => `tl:vote:${dayKey}:tallies`,
  lanternVoters: (dayKey: string) => `tl:vote:${dayKey}:voters`,
  player: (userId: string) => `tl:player:${userId}`,
  playerRated: (userId: string) => `tl:player:${userId}:rated`,
  playerLegacy: (userId: string) => `tl:player:${userId}:legacy`,
} as const;

export function getIsoWeekKey(dayKey: string): string {
  const dt = new Date(`${dayKey}T00:00:00.000Z`);
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getUtcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getPreviousUtcDayKey(dayKey: string): string {
  const dt = new Date(`${dayKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function getPublicPlayerId(userId: string, secretSeed: string): string {
  if (userId === 'foreman') return 'foreman';
  return `m_${createHash('sha256')
    .update(`${secretSeed}:${userId}`)
    .digest('hex')
    .slice(0, 12)}`;
}

type StoredPlayerProfile = {
  hideUsername: boolean;
  bankedGems: number;
  guidedCount: number;
  fooledCount: number;
  totalWalksGiven: number;
  streak: number;
  lastExpeditionDay: string;
  subscribed: boolean;
  lastCommentDay: string;
};

function parsePlayerProfile(
  raw: Record<string, string>
): StoredPlayerProfile {
  return {
    hideUsername: raw.hideUsername === '1',
    bankedGems: Number(raw.bankedGems ?? '0') || 0,
    guidedCount: Number(raw.guidedCount ?? '0') || 0,
    fooledCount: Number(raw.fooledCount ?? '0') || 0,
    totalWalksGiven: Number(raw.totalWalksGiven ?? '0') || 0,
    streak: Number(raw.streak ?? '0') || 0,
    lastExpeditionDay: raw.lastExpeditionDay ?? '',
    subscribed: raw.subscribed === '1',
    lastCommentDay: raw.lastCommentDay ?? '',
  };
}

function computeEffectiveStreak(
  profile: StoredPlayerProfile,
  dayKey: string
): number {
  if (profile.streak <= 0) return 0;
  if (
    profile.lastExpeditionDay === dayKey ||
    profile.lastExpeditionDay === getPreviousUtcDayKey(dayKey)
  ) {
    return profile.streak;
  }
  return 0;
}

function safeParseJson<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    const parsed: T = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

function parseLayerId(val: string | undefined): RockLayerId {
  if (val === '1') return 1;
  if (val === '2') return 2;
  if (val === '3') return 3;
  return 0;
}

function parseMineFromHashes(
  meta: Record<string, string>,
  tilesRaw: Record<string, string>,
  signsRaw: Record<string, string>,
  relicsRaw: Record<string, string>
): MineState | null {
  const secretSeed = meta.secretSeed;
  if (!secretSeed) return null;

  const tiles: Record<string, RevealedTile> = {};
  for (const [k, v] of Object.entries(tilesRaw)) {
    const parsed = safeParseJson<RevealedTile>(v);
    if (parsed) tiles[k] = parsed;
  }

  const signs: Record<string, SignRecord> = {};
  for (const [k, v] of Object.entries(signsRaw)) {
    const parsed = safeParseJson<SignRecord>(v);
    if (parsed) signs[k] = parsed;
  }

  const relics: RelicEntry[] = [];
  for (const v of Object.values(relicsRaw)) {
    const parsed = safeParseJson<RelicEntry>(v);
    if (parsed) relics.push(parsed);
  }

  let lanternCoord: Coord | undefined;
  const lRow = meta.lanternRow;
  const lCol = meta.lanternCol;
  if (lRow !== undefined && lCol !== undefined && lRow !== '' && lCol !== '') {
    const r = Number(lRow);
    const c = Number(lCol);
    if (Number.isInteger(r) && Number.isInteger(c)) {
      lanternCoord = { row: r, col: c };
    }
  }

  return {
    secretSeed,
    maxDepth: Number(meta.maxDepth ?? '3') || 3,
    unlockedLayer: parseLayerId(meta.unlockedLayer),
    paused: meta.paused === '1',
    tiles,
    signs,
    relics,
    totalExpeditions: Number(meta.totalExpeditions ?? '0') || 0,
    ...(lanternCoord !== undefined ? { lanternCoord } : {}),
  };
}

export async function ensureMineInitialized(
  redis: RedisLike,
  dayKey: string = getUtcDayKey()
): Promise<MineState> {
  const existingMeta = await redis.hGetAll(REDIS_KEYS.meta);
  if (existingMeta.secretSeed) {
    const [tilesRaw, signsRaw, relicsRaw] = await Promise.all([
      redis.hGetAll(REDIS_KEYS.tiles),
      redis.hGetAll(REDIS_KEYS.signs),
      redis.hGetAll(REDIS_KEYS.relics),
    ]);
    const parsed = parseMineFromHashes(
      existingMeta,
      tilesRaw,
      signsRaw,
      relicsRaw
    );
    if (parsed) {
      if (existingMeta.lanternDay !== dayKey) {
        const prevTallies = await redis.hGetAll(
          REDIS_KEYS.lanternTallies(getPreviousUtcDayKey(dayKey))
        );
        let bestCoord: Coord | undefined;
        let bestVotes = 0;
        for (const [key, rawCount] of Object.entries(prevTallies)) {
          const votes = Number(rawCount) || 0;
          if (votes <= 0) continue;
          const coord = parseCoordKey(key);
          if (!coord || !parsed.tiles[key]) continue;
          if (
            votes > bestVotes ||
            (votes === bestVotes &&
              bestCoord !== undefined &&
              coord.row > bestCoord.row)
          ) {
            bestVotes = votes;
            bestCoord = coord;
          }
        }
        if (bestCoord) {
          await redis.hSet(REDIS_KEYS.meta, {
            lanternDay: dayKey,
            lanternRow: String(bestCoord.row),
            lanternCol: String(bestCoord.col),
          });
          return { ...parsed, lanternCoord: bestCoord };
        }
        await redis.hSet(REDIS_KEYS.meta, { lanternDay: dayKey });
      }
      return parsed;
    }
  }

  const seed = randomBytes(32).toString('hex');
  const starter = createStarterMine(seed, dayKey);

  // Use hSetNX on secretSeed as an atomic init guard across cold starts
  const wonInit = await redis.hSetNX(REDIS_KEYS.meta, 'secretSeed', seed);
  if (wonInit === 1) {
    const tileEntries: Record<string, string> = {};
    for (const [k, t] of Object.entries(starter.tiles)) {
      tileEntries[k] = JSON.stringify(t);
    }
    const signEntries: Record<string, string> = {};
    const signMembers: ZMember[] = [];
    let idx = 0;
    for (const [id, s] of Object.entries(starter.signs)) {
      signEntries[id] = JSON.stringify(s);
      signMembers.push({ member: id, score: idx });
      idx += 1;
    }

    await Promise.all([
      redis.hSet(REDIS_KEYS.meta, {
        maxDepth: String(starter.maxDepth),
        unlockedLayer: String(starter.unlockedLayer),
        paused: '0',
        totalExpeditions: '0',
      }),
      redis.hSet(REDIS_KEYS.tiles, tileEntries),
      redis.hSet(REDIS_KEYS.signs, signEntries),
      signMembers.length > 0
        ? redis.zAdd(REDIS_KEYS.signIds, ...signMembers)
        : Promise.resolve(0),
    ]);
    return starter;
  }

  // Another concurrent request won initialization; read the committed mine
  const [meta, tilesRaw, signsRaw, relicsRaw] = await Promise.all([
    redis.hGetAll(REDIS_KEYS.meta),
    redis.hGetAll(REDIS_KEYS.tiles),
    redis.hGetAll(REDIS_KEYS.signs),
    redis.hGetAll(REDIS_KEYS.relics),
  ]);
  const loaded = parseMineFromHashes(meta, tilesRaw, signsRaw, relicsRaw);
  if (!loaded) {
    throw new Error('Failed to load initialized mine state from Redis');
  }
  return loaded;
}

async function loadAuthorReputations(
  redis: RedisLike,
  signs: Record<string, SignRecord>,
  secretSeed: string
): Promise<Record<string, PlayerReputation>> {
  const out: Record<string, PlayerReputation> = {
    foreman: computeReputation(0, 0),
  };
  // Aggregate sign guided/fooled directly from active signs + foreman stats
  for (const s of Object.values(signs)) {
    if (s.removed) continue;
    const prev = out[s.authorId] ?? computeReputation(0, 0);
    out[s.authorId] = computeReputation(
      prev.guidedCount + s.guidedCount,
      prev.fooledCount + s.fooledCount
    );
  }
  // Ensure we keep compiler happy about unused params if needed
  void redis;
  void secretSeed;
  return out;
}

function applyPrivacyToMine(
  mine: MineState,
  anonIds: Record<string, string>
): MineState {
  const isAnon = (id: string) => anonIds[id] === '1';

  const tiles: Record<string, RevealedTile> = {};
  for (const [k, t] of Object.entries(mine.tiles)) {
    tiles[k] = isAnon(t.dugById) ? { ...t, dugByName: 'Anonymous Miner' } : t;
  }

  const signs: Record<string, SignRecord> = {};
  for (const [k, s] of Object.entries(mine.signs)) {
    signs[k] = isAnon(s.authorId)
      ? { ...s, authorName: 'Anonymous Miner' }
      : s;
  }

  const relics = mine.relics.map((r) =>
    isAnon(r.finderId) ? { ...r, finderName: 'Anonymous Miner' } : r
  );

  return {
    ...mine,
    tiles,
    signs,
    relics,
  };
}

async function ensureWeeklyGoal(
  redis: RedisLike,
  mine: Pick<MineState, 'maxDepth' | 'unlockedLayer'>,
  dayKey: string
): Promise<WeeklyGoalSummary> {
  const weekKey = getIsoWeekKey(dayKey);
  const goalKey = REDIS_KEYS.weekGoal(weekKey);
  const existing = await redis.hGetAll(goalKey);

  let targetDepth = Number(existing.targetDepth ?? '0') || 0;
  let targetLayerId: RockLayerId = parseLayerId(existing.targetLayerId);

  if (targetDepth <= 0) {
    targetLayerId =
      mine.unlockedLayer === 0
        ? 1
        : mine.unlockedLayer === 1
          ? 2
          : 3;
    targetDepth =
      targetLayerId === 1
        ? 20
        : targetLayerId === 2
          ? 40
          : Math.max(60, Math.ceil((mine.maxDepth + 1) / 10) * 10);

    const won = await redis.hSetNX(goalKey, 'targetDepth', String(targetDepth));
    if (won === 1) {
      await redis.hSet(goalKey, {
        targetLayerId: String(targetLayerId),
        startDepth: String(mine.maxDepth),
      });
    } else {
      const reloaded = await redis.hGetAll(goalKey);
      targetDepth = Number(reloaded.targetDepth ?? String(targetDepth)) || targetDepth;
      targetLayerId = parseLayerId(reloaded.targetLayerId);
    }
  }

  const layerDef = ROCK_LAYERS[targetLayerId] ?? ROCK_LAYERS[3]!;
  return {
    weekKey,
    currentDepth: mine.maxDepth,
    targetDepth,
    targetLayerId,
    targetLayerName: layerDef.name,
    unlocked: mine.maxDepth >= targetDepth,
  };
}

async function buildLanternVoteSummary(
  redis: RedisLike,
  mine: Pick<MineState, 'maxDepth' | 'tiles' | 'lanternCoord'>,
  userId: string,
  dayKey: string
): Promise<LanternVoteSummary> {
  const [talliesRaw, userVoteRaw] = await Promise.all([
    redis.hGetAll(REDIS_KEYS.lanternTallies(dayKey)),
    redis.hGet(REDIS_KEYS.lanternVoters(dayKey), userId),
  ]);

  const votesByKey = new Map<string, number>();
  let totalVotes = 0;
  for (const [k, v] of Object.entries(talliesRaw)) {
    const count = Number(v) || 0;
    if (count > 0 && mine.tiles[k]) {
      votesByKey.set(k, count);
      totalVotes += count;
    }
  }

  const candidateKeys = new Set<string>(votesByKey.keys());
  for (const liftRow of getUnlockedLiftRows(mine.maxDepth)) {
    const lk = coordKey(liftRow, 4);
    if (mine.tiles[lk]) candidateKeys.add(lk);
  }

  const deepSafeTiles = Object.values(mine.tiles)
    .filter((t) => !isHazardOutcome(t.outcome))
    .sort((a, b) => b.row - a.row || Math.abs(a.col - 4) - Math.abs(b.col - 4))
    .slice(0, 5);
  for (const t of deepSafeTiles) {
    if (candidateKeys.size >= 8) break;
    candidateKeys.add(coordKey(t.row, t.col));
  }

  const candidates: LanternVoteCandidate[] = [];
  for (const k of candidateKeys) {
    const coord = parseCoordKey(k);
    const tile = mine.tiles[k];
    if (!coord || !tile) continue;
    const votes = votesByKey.get(k) ?? 0;
    const layer = getLayerForRow(coord.row);
    const label =
      tile.outcome === 'lift'
        ? `Lift Row ${coord.row}`
        : `Row ${coord.row}, Col ${coord.col} (${layer.name})`;
    candidates.push({ coord, votes, label });
  }

  candidates.sort(
    (a, b) => b.votes - a.votes || b.coord.row - a.coord.row || a.coord.col - b.coord.col
  );

  const userVoteCoord = userVoteRaw ? parseCoordKey(userVoteRaw) ?? undefined : undefined;

  return {
    dayKey,
    candidates: candidates.slice(0, 8),
    totalVotes,
    ...(mine.lanternCoord !== undefined ? { activeLanternCoord: mine.lanternCoord } : {}),
    ...(userVoteCoord !== undefined ? { userVoteCoord } : {}),
  };
}

export async function getMineSnapshot(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  dayKey: string = getUtcDayKey()
): Promise<MineSnapshotResponse> {
  const rawMine = await ensureMineInitialized(redis, dayKey);
  const publicId = getPublicPlayerId(userId, rawMine.secretSeed);
  const dayExpKey = REDIS_KEYS.dayExp(dayKey);

  const [
    expRaw,
    playerRaw,
    ratedRaw,
    legacyRaw,
    anonIds,
    minersToday,
    weeklyGoal,
    lanternVote,
  ] = await Promise.all([
    redis.hGet(dayExpKey, userId),
    redis.hGetAll(REDIS_KEYS.player(userId)),
    redis.hGetAll(REDIS_KEYS.playerRated(userId)),
    redis.hGetAll(REDIS_KEYS.playerLegacy(userId)),
    redis.hGetAll(REDIS_KEYS.anonIds),
    redis.hLen(dayExpKey),
    ensureWeeklyGoal(redis, rawMine, dayKey),
    buildLanternVoteSummary(redis, rawMine, userId, dayKey),
  ]);

  const profile = parsePlayerProfile(playerRaw);
  if (profile.hideUsername && anonIds[publicId] !== '1') {
    await redis.hSet(REDIS_KEYS.anonIds, { [publicId]: '1' });
    anonIds[publicId] = '1';
  }
  const mine = applyPrivacyToMine(rawMine, anonIds);
  const savedExp = safeParseJson<ExpeditionState>(expRaw);
  const expedition = savedExp ?? startExpedition(mine, publicId, dayKey);
  const authorReputations = await loadAuthorReputations(
    redis,
    mine.signs,
    mine.secretSeed
  );
  const displayName = profile.hideUsername ? 'Anonymous Miner' : username;

  let tunnelWalksOnYourTiles = 0;
  for (const tile of Object.values(mine.tiles)) {
    if (tile.dugById === publicId) {
      tunnelWalksOnYourTiles += tile.walkCount;
    }
  }
  const ownReputation =
    authorReputations[publicId] ??
    computeReputation(profile.guidedCount, profile.fooledCount);

  const legacyFeedback: SignFeedbackItem[] = [];
  for (const v of Object.values(legacyRaw)) {
    const parsed = safeParseJson<SignFeedbackItem>(v);
    if (parsed) {
      legacyFeedback.push(
        anonIds[parsed.readerId] === '1'
          ? { ...parsed, readerName: 'Anonymous Miner' }
          : parsed
      );
    }
  }
  legacyFeedback.reverse();

  return {
    mine: toPublicMineView(mine),
    expedition,
    player: {
      playerId: publicId,
      username: profile.hideUsername ? 'Anonymous Miner' : username,
      displayName,
      hideUsername: profile.hideUsername,
      bankedGems: profile.bankedGems,
      streak: computeEffectiveStreak(profile, dayKey),
      tunnelWalksOnYourTiles,
      reputation: ownReputation,
      subscribed: profile.subscribed,
      commentPostedToday: profile.lastCommentDay === dayKey,
    },
    ratedSignIds: Object.keys(ratedRaw),
    authorReputations,
    legacyFeedback,
    weeklyGoal,
    lanternVote,
    minersToday,
    dayKey,
    isModerator,
  };
}

export async function getPreviewSummary(
  redis: RedisLike,
  dayKey: string = getUtcDayKey()
): Promise<PreviewSummaryResponse> {
  const rawMine = await ensureMineInitialized(redis, dayKey);
  const [minersToday, recentIds, anonIds] = await Promise.all([
    redis.hLen(REDIS_KEYS.dayExp(dayKey)),
    redis.zRange(REDIS_KEYS.signIds, -10, -1, { by: 'rank' }),
    redis.hGetAll(REDIS_KEYS.anonIds),
  ]);
  const mine = applyPrivacyToMine(rawMine, anonIds);

  let newestSign: SignRecord | null = null;
  for (let i = recentIds.length - 1; i >= 0; i -= 1) {
    const entry = recentIds[i];
    if (!entry) continue;
    const candidate = mine.signs[entry.member];
    if (candidate && !candidate.removed) {
      newestSign = candidate;
      break;
    }
  }

  return {
    maxDepth: mine.maxDepth,
    unlockedLayer: mine.unlockedLayer,
    minersToday,
    newestSign,
    paused: mine.paused,
  };
}

export async function performDigTransaction(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  startLiftRow: number,
  path: readonly Coord[],
  target: Coord,
  dayKey: string = getUtcDayKey()
): Promise<DigResponse> {
  await ensureMineInitialized(redis, dayKey);
  const dayExpKey = REDIS_KEYS.dayExp(dayKey);
  const playerKey = REDIS_KEYS.player(userId);
  const targetKey = coordKey(target.row, target.col);

  const MAX_ATTEMPTS = 4;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const txn = await redis.watch(REDIS_KEYS.tiles, REDIS_KEYS.meta, dayExpKey);

    const [meta, tilesRaw, signsRaw, relicsRaw, expRaw, playerRaw] =
      await Promise.all([
        redis.hGetAll(REDIS_KEYS.meta),
        redis.hGetAll(REDIS_KEYS.tiles),
        redis.hGetAll(REDIS_KEYS.signs),
        redis.hGetAll(REDIS_KEYS.relics),
        redis.hGet(dayExpKey, userId),
        redis.hGetAll(playerKey),
      ]);

    const mine = parseMineFromHashes(meta, tilesRaw, signsRaw, relicsRaw);
    if (!mine) {
      await txn.discard().catch(() => undefined);
      return { status: 'error', message: 'Mine state could not be loaded.' };
    }

    const publicId = getPublicPlayerId(userId, mine.secretSeed);
    const existingExp = safeParseJson<ExpeditionState>(expRaw);
    if (existingExp && existingExp.status !== 'exploring') {
      await txn.discard().catch(() => undefined);
      return {
        status: 'error',
        message: 'You already completed your daily dig.',
      };
    }

    // Conflict check: if another miner already dug this exact target tile, keep second player's turn!
    if (mine.tiles[targetKey]) {
      await txn.discard().catch(() => undefined);
      const snapshot = await getMineSnapshot(
        redis,
        userId,
        username,
        isModerator,
        dayKey
      );
      return {
        status: 'conflict',
        message:
          'Another miner dug that tile first! Your turn is safe — pick another spot.',
        snapshot,
      };
    }

    const walkedRes = validateWalkSequence(
      mine,
      publicId,
      dayKey,
      startLiftRow,
      path
    );
    if (!walkedRes.ok) {
      await txn.discard().catch(() => undefined);
      return { status: 'error', message: walkedRes.message };
    }

    const profile = parsePlayerProfile(playerRaw);
    const displayName = profile.hideUsername ? 'Anonymous Miner' : username;
    const generated = generateTileFromSeed(
      mine.secretSeed,
      target.row,
      target.col
    );
    const digRes = applyDigOutcome(
      mine,
      walkedRes.value,
      target,
      generated,
      displayName
    );
    if (!digRes.ok) {
      await txn.discard().catch(() => undefined);
      if (digRes.code === 'TILE_ALREADY_REVEALED') {
        const snapshot = await getMineSnapshot(
          redis,
          userId,
          username,
          isModerator,
          dayKey
        );
        return {
          status: 'conflict',
          message: digRes.message,
          snapshot,
        };
      }
      return { status: 'error', message: digRes.message };
    }

    const {
      mine: nextMine,
      expedition: nextExp,
      revealedTile,
      creditedWalkTileKeys,
      unlockedNewLiftRow,
    } = digRes.value;

    const tileUpdates: Record<string, string> = {
      [targetKey]: JSON.stringify(revealedTile),
    };
    if (unlockedNewLiftRow !== null) {
      const liftKey = coordKey(unlockedNewLiftRow, 4);
      const liftTile = nextMine.tiles[liftKey];
      if (liftTile) {
        tileUpdates[liftKey] = JSON.stringify(liftTile);
      }
    }
    for (const wk of creditedWalkTileKeys) {
      const walkedTile = nextMine.tiles[wk];
      if (walkedTile) {
        tileUpdates[wk] = JSON.stringify(walkedTile);
      }
    }

    const weeklyGoal = await ensureWeeklyGoal(redis, mine, dayKey);
    const nextUnlockedLayer =
      nextMine.maxDepth >= weeklyGoal.targetDepth &&
      mine.unlockedLayer < weeklyGoal.targetLayerId
        ? weeklyGoal.targetLayerId
        : mine.unlockedLayer;

    await txn.multi();
    await txn.hSet(REDIS_KEYS.tiles, tileUpdates);
    await txn.hSet(REDIS_KEYS.meta, {
      maxDepth: String(nextMine.maxDepth),
      totalExpeditions: String(nextMine.totalExpeditions),
      unlockedLayer: String(nextUnlockedLayer),
    });
    if (
      revealedTile.outcome === 'relic' &&
      revealedTile.relicId &&
      revealedTile.relicName
    ) {
      const relic = nextMine.relics[nextMine.relics.length - 1];
      if (relic) {
        await txn.hSet(REDIS_KEYS.relics, {
          [relic.id]: JSON.stringify(relic),
        });
      }
    }
    await txn.hSet(dayExpKey, {
      [userId]: JSON.stringify(nextExp),
    });
    await txn.hSet(REDIS_KEYS.pubToUser, {
      [publicId]: userId,
    });
    if (nextExp.dayGems > 0) {
      await txn.hIncrBy(playerKey, 'bankedGems', nextExp.dayGems);
    }

    let aborted = false;
    try {
      const execResult = await txn.exec();
      if (!Array.isArray(execResult) || execResult.length === 0) {
        aborted = true;
      }
    } catch {
      aborted = true;
    }

    if (!aborted) {
      // Best-effort walk credit counter on original diggers' profiles
      const walkCreditsByAuthor = new Map<string, number>();
      for (const wk of creditedWalkTileKeys) {
        const t = mine.tiles[wk];
        if (t && t.dugById !== 'foreman') {
          walkCreditsByAuthor.set(
            t.dugById,
            (walkCreditsByAuthor.get(t.dugById) ?? 0) + 1
          );
        }
      }
      // Note: totalWalksGiven is also updated via an auxiliary publicId->userId index in Phase 4
      void walkCreditsByAuthor;

      const snapshot = await getMineSnapshot(
        redis,
        userId,
        username,
        isModerator,
        dayKey
      );
      return {
        status: 'ok',
        snapshot,
        unlockedNewLiftRow,
      };
    }
  }

  // After max retries, return conflict so the player safely keeps their turn
  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return {
    status: 'conflict',
    message: 'Busy tunnel! Your turn is safe — please tap to dig again.',
    snapshot,
  };
}

export async function performPlaceSign(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  subject: SignSubject,
  direction: SignDirection,
  dayKey: string = getUtcDayKey()
): Promise<PlaceSignResponse> {
  await ensureMineInitialized(redis, dayKey);
  const dayExpKey = REDIS_KEYS.dayExp(dayKey);
  const playerKey = REDIS_KEYS.player(userId);

  const txn = await redis.watch(REDIS_KEYS.signs, dayExpKey);
  const [meta, tilesRaw, signsRaw, relicsRaw, expRaw, playerRaw] =
    await Promise.all([
      redis.hGetAll(REDIS_KEYS.meta),
      redis.hGetAll(REDIS_KEYS.tiles),
      redis.hGetAll(REDIS_KEYS.signs),
      redis.hGetAll(REDIS_KEYS.relics),
      redis.hGet(dayExpKey, userId),
      redis.hGetAll(playerKey),
    ]);

  const mine = parseMineFromHashes(meta, tilesRaw, signsRaw, relicsRaw);
  const exp = safeParseJson<ExpeditionState>(expRaw);
  if (!mine || !exp) {
    await txn.discard().catch(() => undefined);
    return { status: 'error', message: 'Dig one tile before placing a sign.' };
  }

  const profile = parsePlayerProfile(playerRaw);
  const displayName = profile.hideUsername ? 'Anonymous Miner' : username;
  const signId = `s_${dayKey}_${randomBytes(4).toString('hex')}`;

  const placed = placeSign(mine, exp, subject, direction, displayName, signId);
  if (!placed.ok) {
    await txn.discard().catch(() => undefined);
    return { status: 'error', message: placed.message };
  }

  // Update daily streak once per completed expedition day
  const yesterdayKey = getPreviousUtcDayKey(dayKey);
  let nextStreak = profile.streak;
  if (profile.lastExpeditionDay !== dayKey) {
    nextStreak =
      profile.lastExpeditionDay === yesterdayKey ? profile.streak + 1 : 1;
  }

  await txn.multi();
  await txn.hSet(REDIS_KEYS.signs, {
    [signId]: JSON.stringify(placed.value.sign),
  });
  await txn.zAdd(REDIS_KEYS.signIds, { member: signId, score: Date.now() });
  await txn.hSet(dayExpKey, {
    [userId]: JSON.stringify(placed.value.expedition),
  });
  await txn.hSet(playerKey, {
    streak: String(nextStreak),
    lastExpeditionDay: dayKey,
  });
  await txn.hSet(REDIS_KEYS.pubToUser, {
    [placed.value.sign.authorId]: userId,
  });

  try {
    const res = await txn.exec();
    if (!Array.isArray(res) || res.length === 0) {
      return { status: 'error', message: 'Conflict saving sign; try again.' };
    }
  } catch {
    return { status: 'error', message: 'Conflict saving sign; try again.' };
  }

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function performRateSign(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  signId: string,
  rating: SignRating,
  pathVisitedKeys: readonly string[] = [],
  dayKey: string = getUtcDayKey()
): Promise<RateSignResponse> {
  await ensureMineInitialized(redis, dayKey);
  const dayExpKey = REDIS_KEYS.dayExp(dayKey);
  const ratedKey = REDIS_KEYS.playerRated(userId);

  const txn = await redis.watch(REDIS_KEYS.signs, ratedKey);
  const [meta, tilesRaw, signsRaw, relicsRaw, expRaw, ratedRaw, readerPlayerRaw] =
    await Promise.all([
      redis.hGetAll(REDIS_KEYS.meta),
      redis.hGetAll(REDIS_KEYS.tiles),
      redis.hGetAll(REDIS_KEYS.signs),
      redis.hGetAll(REDIS_KEYS.relics),
      redis.hGet(dayExpKey, userId),
      redis.hGetAll(ratedKey),
      redis.hGetAll(REDIS_KEYS.player(userId)),
    ]);

  const mine = parseMineFromHashes(meta, tilesRaw, signsRaw, relicsRaw);
  if (!mine) {
    await txn.discard().catch(() => undefined);
    return { status: 'error', message: 'Mine state unavailable.' };
  }

  const publicId = getPublicPlayerId(userId, mine.secretSeed);
  const savedExp = safeParseJson<ExpeditionState>(expRaw);
  const baseExp = savedExp ?? startExpedition(mine, publicId, dayKey);

  // Server-verify that any claimed visited keys are real revealed tiles reachable from the lift stop
  const verifiedVisited = new Set<string>(baseExp.visitedKeys);
  for (const key of pathVisitedKeys) {
    if (verifiedVisited.has(key)) continue;
    const coord = parseCoordKey(key);
    if (!coord || !mine.tiles[key]) continue;
    const reachable = findShortestPath(
      mine,
      baseExp.position,
      coord,
      baseExp.oilRemaining,
      baseExp.lanternBonusClaimed
    );
    if (reachable !== null) {
      verifiedVisited.add(key);
    }
  }

  const expForCheck: ExpeditionState = {
    ...baseExp,
    visitedKeys: Array.from(verifiedVisited),
  };

  const ratedRes = rateSign(
    mine,
    expForCheck,
    signId,
    rating,
    Object.keys(ratedRaw)
  );
  if (!ratedRes.ok) {
    await txn.discard().catch(() => undefined);
    return { status: 'error', message: ratedRes.message };
  }

  await txn.multi();
  await txn.hSet(REDIS_KEYS.signs, {
    [signId]: JSON.stringify(ratedRes.value.sign),
  });
  await txn.hSet(ratedKey, {
    [signId]: rating,
  });

  try {
    const res = await txn.exec();
    if (!Array.isArray(res) || res.length === 0) {
      return { status: 'error', message: 'Could not save rating; try again.' };
    }
  } catch {
    return { status: 'error', message: 'Could not save rating; try again.' };
  }

  // Record legacy feedback on the sign author's ledger
  const ratedSign = ratedRes.value.sign;
  if (!ratedSign.isForeman) {
    const authorUserId = await redis.hGet(
      REDIS_KEYS.pubToUser,
      ratedSign.authorId
    );
    if (authorUserId) {
      const readerProfile = parsePlayerProfile(readerPlayerRaw);
      const feedback: SignFeedbackItem = {
        signId: ratedSign.id,
        signText: formatSignText(ratedSign.subject, ratedSign.direction),
        readerId: publicId,
        readerName: readerProfile.hideUsername ? 'Anonymous Miner' : username,
        rating,
        dayKey,
      };
      await Promise.all([
        redis.hSet(REDIS_KEYS.playerLegacy(authorUserId), {
          [`${signId}:${publicId}`]: JSON.stringify(feedback),
        }),
        redis.hIncrBy(
          REDIS_KEYS.player(authorUserId),
          rating === 'guided' ? 'guidedCount' : 'fooledCount',
          1
        ),
      ]);
    }
  }

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function setPrivacyPreference(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  hideUsername: boolean,
  dayKey: string = getUtcDayKey()
): Promise<SnapshotActionResponse> {
  const mine = await ensureMineInitialized(redis, dayKey);
  const publicId = getPublicPlayerId(userId, mine.secretSeed);

  await redis.hSet(REDIS_KEYS.player(userId), {
    hideUsername: hideUsername ? '1' : '0',
  });
  if (hideUsername) {
    await redis.hSet(REDIS_KEYS.anonIds, { [publicId]: '1' });
  } else {
    await redis.hDel(REDIS_KEYS.anonIds, [publicId]);
  }

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function modRemoveSign(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  signId: string,
  dayKey: string = getUtcDayKey()
): Promise<SnapshotActionResponse> {
  if (!isModerator) {
    return { status: 'error', message: 'Moderator permission required.' };
  }
  await ensureMineInitialized(redis, dayKey);
  const raw = await redis.hGet(REDIS_KEYS.signs, signId);
  const sign = safeParseJson<SignRecord>(raw);
  if (!sign) {
    return { status: 'error', message: 'Sign not found.' };
  }
  const updated: SignRecord = { ...sign, removed: true };
  await redis.hSet(REDIS_KEYS.signs, { [signId]: JSON.stringify(updated) });

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function modSetPaused(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  paused: boolean,
  dayKey: string = getUtcDayKey()
): Promise<SnapshotActionResponse> {
  if (!isModerator) {
    return { status: 'error', message: 'Moderator permission required.' };
  }
  await ensureMineInitialized(redis, dayKey);
  await redis.hSet(REDIS_KEYS.meta, { paused: paused ? '1' : '0' });

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function modResetMine(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  dayKey: string = getUtcDayKey()
): Promise<SnapshotActionResponse> {
  if (!isModerator) {
    return { status: 'error', message: 'Moderator permission required.' };
  }
  await redis.del(
    REDIS_KEYS.meta,
    REDIS_KEYS.tiles,
    REDIS_KEYS.signs,
    REDIS_KEYS.signIds,
    REDIS_KEYS.relics,
    REDIS_KEYS.anonIds,
    REDIS_KEYS.pubToUser,
    REDIS_KEYS.dayExp(dayKey),
    REDIS_KEYS.weekGoal(getIsoWeekKey(dayKey)),
    REDIS_KEYS.lanternTallies(dayKey),
    REDIS_KEYS.lanternVoters(dayKey)
  );
  const fresh = await ensureMineInitialized(redis, dayKey);
  const profileRaw = await redis.hGetAll(REDIS_KEYS.player(userId));
  if (profileRaw.hideUsername === '1') {
    const publicId = getPublicPlayerId(userId, fresh.secretSeed);
    await redis.hSet(REDIS_KEYS.anonIds, { [publicId]: '1' });
  }

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export async function claimDailyPostSlot(
  redis: RedisLike,
  dayKey: string = getUtcDayKey()
): Promise<boolean> {
  const claimed = await redis.hSetNX(REDIS_KEYS.dailyPosts, dayKey, 'pending');
  return claimed === 1;
}

export async function recordDailyPostId(
  redis: RedisLike,
  dayKey: string,
  postId: string
): Promise<void> {
  await redis.hSet(REDIS_KEYS.dailyPosts, { [dayKey]: postId });
}

export async function releaseDailyPostSlot(
  redis: RedisLike,
  dayKey: string
): Promise<void> {
  await redis.hDel(REDIS_KEYS.dailyPosts, [dayKey]);
}

export async function getDailyPostId(
  redis: RedisLike,
  dayKey: string = getUtcDayKey()
): Promise<string | undefined> {
  return redis.hGet(REDIS_KEYS.dailyPosts, dayKey);
}

export async function markCommentPostedToday(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  dayKey: string = getUtcDayKey()
): Promise<MineSnapshotResponse> {
  await redis.hSet(REDIS_KEYS.player(userId), { lastCommentDay: dayKey });
  return getMineSnapshot(redis, userId, username, isModerator, dayKey);
}

export async function markSubscribed(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  dayKey: string = getUtcDayKey()
): Promise<MineSnapshotResponse> {
  await redis.hSet(REDIS_KEYS.player(userId), { subscribed: '1' });
  return getMineSnapshot(redis, userId, username, isModerator, dayKey);
}

export async function castLanternVote(
  redis: RedisLike,
  userId: string,
  username: string,
  isModerator: boolean,
  coord: Coord,
  dayKey: string = getUtcDayKey()
): Promise<SnapshotActionResponse> {
  const mine = await ensureMineInitialized(redis, dayKey);
  const targetKey = coordKey(coord.row, coord.col);
  const tile = mine.tiles[targetKey];
  if (!tile) {
    return {
      status: 'error',
      message: 'You can only vote to place the lantern on an existing tunnel.',
    };
  }
  if (isHazardOutcome(tile.outcome)) {
    return {
      status: 'error',
      message: 'Cannot place the lantern inside an unstable hazard tile.',
    };
  }

  const votersKey = REDIS_KEYS.lanternVoters(dayKey);
  const talliesKey = REDIS_KEYS.lanternTallies(dayKey);

  const txn = await redis.watch(votersKey, talliesKey);
  const prevVote = await redis.hGet(votersKey, userId);

  if (prevVote !== targetKey) {
    await txn.multi();
    if (prevVote) {
      await txn.hIncrBy(talliesKey, prevVote, -1);
    }
    await txn.hIncrBy(talliesKey, targetKey, 1);
    await txn.hSet(votersKey, { [userId]: targetKey });

    try {
      const res = await txn.exec();
      if (!Array.isArray(res) || res.length === 0) {
        return {
          status: 'error',
          message: 'Vote conflict — please tap again.',
        };
      }
    } catch {
      return {
        status: 'error',
        message: 'Vote conflict — please tap again.',
      };
    }
  } else {
    await txn.discard().catch(() => undefined);
  }

  const snapshot = await getMineSnapshot(
    redis,
    userId,
    username,
    isModerator,
    dayKey
  );
  return { status: 'ok', snapshot };
}

export function buildProposedFlairText(
  streak: number,
  reputationLabel: string
): string {
  return streak > 0
    ? `⛏️ ${reputationLabel} · ${streak}d`
    : `⛏️ ${reputationLabel}`;
}

export function isAppFlairText(text: string | null | undefined): boolean {
  if (!text) return false;
  return text.startsWith('⛏️ ');
}

export async function getPlayerFlairOptIn(
  redis: RedisLike,
  userId: string
): Promise<boolean> {
  const val = await redis.hGet(REDIS_KEYS.player(userId), 'flairOptIn');
  return val === '1';
}

export async function markPlayerFlairOptIn(
  redis: RedisLike,
  userId: string,
  flairText: string
): Promise<void> {
  await redis.hSet(REDIS_KEYS.player(userId), {
    flairOptIn: '1',
    flairText,
  });
}
