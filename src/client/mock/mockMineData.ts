import type {
  LanternVoteSummary,
  SignFeedbackItem,
  WeeklyGoalSummary,
} from '../../shared/api.ts';
import {
  applyDigOutcome,
  computeReputation,
  coordKey,
  coordsEqual,
  createStarterMine,
  formatSignText,
  generateTileFromSeed,
  placeSign,
  rateSign,
  startExpedition,
  toPublicMineView,
  type Coord,
  type ExpeditionState,
  type MineState,
  type PlayerReputation,
  type PublicMineView,
  type SignDirection,
  type SignRating,
  type SignRecord,
  type SignSubject,
} from '../../shared/game/index.ts';

export type MockPlayerStats = {
  playerId: string;
  username: string;
  hideUsername: boolean;
  bankedGems: number;
  streak: number;
  tunnelWalksOnYourTiles: number;
  reputation: PlayerReputation;
  minersToday: number;
  subscribed: boolean;
  commentPostedToday: boolean;
};

export type MockWorldState = {
  internalMine: MineState;
  publicMine: PublicMineView;
  expedition: ExpeditionState;
  player: MockPlayerStats;
  ratedSignIds: string[];
  authorReputations: Record<string, PlayerReputation>;
  legacyFeedback: SignFeedbackItem[];
  weeklyGoal: WeeklyGoalSummary;
  lanternVote: LanternVoteSummary;
};

const MOCK_SEED = 'mock-phase2-seed-2026';
const MOCK_DAY = '2026-12-08';

function createRichMockMine(): {
  mine: MineState;
  authorReputations: Record<string, PlayerReputation>;
} {
  const mine = createStarterMine(MOCK_SEED, MOCK_DAY);

  const dugSteps: Array<{
    coord: Coord;
    outcome: 'empty' | 'gems' | 'relic' | 'gas' | 'cave_in' | 'lift';
    gems: number;
    dugById: string;
    dugByName: string;
    walkCount: number;
    relicId?: string;
    relicName?: string;
  }> = [
    {
      coord: { row: 3, col: 4 },
      outcome: 'empty',
      gems: 0,
      dugById: 'mock-you',
      dugByName: 'u/MinerYou',
      walkCount: 12,
    },
    {
      coord: { row: 4, col: 4 },
      outcome: 'gems',
      gems: 2,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 9,
    },
    {
      coord: { row: 5, col: 4 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 8,
    },
    {
      coord: { row: 6, col: 4 },
      outcome: 'gas',
      gems: 0,
      dugById: 'p-sly',
      dugByName: 'SlyCanary',
      walkCount: 6,
    },
    {
      coord: { row: 6, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-rat',
      dugByName: 'TunnelRat',
      walkCount: 7,
    },
    {
      coord: { row: 7, col: 5 },
      outcome: 'relic',
      gems: 3,
      dugById: 'p-rat',
      dugByName: 'TunnelRat',
      walkCount: 5,
      relicId: 'relic-mock-7-5',
      relicName: 'Amber Quartz Lantern',
    },
    {
      coord: { row: 8, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 4,
    },
    {
      coord: { row: 9, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 4,
    },
    {
      coord: { row: 9, col: 4 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 5,
    },
    {
      coord: { row: 10, col: 4 },
      outcome: 'lift',
      gems: 0,
      dugById: 'foreman',
      dugByName: 'Lift Shaft',
      walkCount: 6,
    },
    {
      coord: { row: 10, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-rat',
      dugByName: 'TunnelRat',
      walkCount: 3,
    },
    {
      coord: { row: 10, col: 3 },
      outcome: 'gems',
      gems: 3,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 2,
    },
    {
      coord: { row: 11, col: 3 },
      outcome: 'cave_in',
      gems: 0,
      dugById: 'p-sly',
      dugByName: 'SlyCanary',
      walkCount: 1,
    },
    {
      coord: { row: 11, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-moss',
      dugByName: 'MossyPick',
      walkCount: 2,
    },
    {
      coord: { row: 12, col: 5 },
      outcome: 'empty',
      gems: 0,
      dugById: 'p-rat',
      dugByName: 'TunnelRat',
      walkCount: 1,
    },
    {
      coord: { row: 12, col: 6 },
      outcome: 'gems',
      gems: 2,
      dugById: 'p-rat',
      dugByName: 'TunnelRat',
      walkCount: 1,
    },
  ];

  for (const step of dugSteps) {
    mine.tiles[coordKey(step.coord.row, step.coord.col)] = {
      row: step.coord.row,
      col: step.coord.col,
      outcome: step.outcome,
      gems: step.gems,
      dugById: step.dugById,
      dugByName: step.dugByName,
      dugAtDay: MOCK_DAY,
      walkCount: step.walkCount,
      ...(step.relicId !== undefined ? { relicId: step.relicId } : {}),
      ...(step.relicName !== undefined ? { relicName: step.relicName } : {}),
    };
    if (step.relicId && step.relicName) {
      mine.relics.push({
        id: step.relicId,
        name: step.relicName,
        row: step.coord.row,
        col: step.coord.col,
        finderId: step.dugById,
        finderName: step.dugByName,
        foundAtDay: MOCK_DAY,
        layerId: 0,
      });
    }
  }

  mine.maxDepth = 12;
  mine.lanternCoord = { row: 10, col: 5 };
  mine.totalExpeditions = 27;

  const extraSigns: SignRecord[] = [
    {
      id: 'sign-moss-1',
      row: 10,
      col: 3,
      subject: 'Danger',
      direction: 'below',
      authorId: 'p-moss',
      authorName: 'MossyPick',
      isForeman: false,
      createdAtDay: MOCK_DAY,
      guidedCount: 8,
      fooledCount: 1,
    },
    {
      id: 'sign-sly-1',
      row: 5,
      col: 4,
      subject: 'Gems',
      direction: 'below',
      authorId: 'p-sly',
      authorName: 'SlyCanary',
      isForeman: false,
      createdAtDay: MOCK_DAY,
      guidedCount: 1,
      fooledCount: 6,
    },
    {
      id: 'sign-rat-1',
      row: 12,
      col: 5,
      subject: 'Gems',
      direction: 'below',
      authorId: 'p-rat',
      authorName: 'TunnelRat',
      isForeman: false,
      createdAtDay: MOCK_DAY,
      guidedCount: 4,
      fooledCount: 0,
    },
  ];

  for (const sign of extraSigns) {
    mine.signs[sign.id] = sign;
  }

  const authorReputations: Record<string, PlayerReputation> = {
    foreman: computeReputation(14, 0),
    'p-moss': computeReputation(8, 1),
    'p-sly': computeReputation(1, 6),
    'p-rat': computeReputation(4, 0),
    'mock-you': computeReputation(5, 1),
  };

  return { mine, authorReputations };
}

export function createInitialMockWorld(): MockWorldState {
  const { mine, authorReputations } = createRichMockMine();
  const expedition = startExpedition(mine, 'mock-you', MOCK_DAY);

  return {
    internalMine: mine,
    publicMine: toPublicMineView(mine),
    expedition,
    player: {
      playerId: 'mock-you',
      username: 'u/MinerYou',
      hideUsername: false,
      bankedGems: 14,
      streak: 3,
      tunnelWalksOnYourTiles: 12,
      reputation: authorReputations['mock-you']!,
      minersToday: 9,
      subscribed: false,
      commentPostedToday: false,
    },
    ratedSignIds: [],
    authorReputations,
    legacyFeedback: [
      {
        signId: 'sign-you-prev-1',
        signText: 'Gems below',
        readerId: 'p-moss',
        readerName: 'MossyPick',
        rating: 'guided',
        dayKey: '2026-12-07',
      },
      {
        signId: 'sign-you-prev-2',
        signText: 'Nothing left',
        readerId: 'p-sly',
        readerName: 'SlyCanary',
        rating: 'fooled',
        dayKey: '2026-12-06',
      },
    ],
    weeklyGoal: {
      weekKey: '2026-W50',
      currentDepth: mine.maxDepth,
      targetDepth: 20,
      targetLayerId: 1,
      targetLayerName: 'Copper Vein',
      unlocked: mine.maxDepth >= 20,
    },
    lanternVote: {
      dayKey: MOCK_DAY,
      activeLanternCoord: { row: 10, col: 5 },
      candidates: [
        { coord: { row: 10, col: 4 }, votes: 4, label: 'Lift Row 10' },
        {
          coord: { row: 12, col: 5 },
          votes: 3,
          label: 'Row 12, Col 5 (Topsoil & Shale)',
        },
        {
          coord: { row: 10, col: 5 },
          votes: 1,
          label: 'Row 10, Col 5 (Topsoil & Shale)',
        },
      ],
      totalVotes: 8,
    },
  };
}

export function resolveMockLanternVote(
  world: MockWorldState,
  coord: Coord
): MockWorldState {
  const prev = world.lanternVote.userVoteCoord;
  if (prev && coordsEqual(prev, coord)) return world;
  const totalDelta = prev ? 0 : 1;
  const nextCandidates = world.lanternVote.candidates.map((c) => {
    if (prev && coordsEqual(c.coord, prev)) {
      return { ...c, votes: Math.max(0, c.votes - 1) };
    }
    if (coordsEqual(c.coord, coord)) {
      return { ...c, votes: c.votes + 1 };
    }
    return c;
  });
  return {
    ...world,
    lanternVote: {
      ...world.lanternVote,
      userVoteCoord: coord,
      candidates: nextCandidates,
      totalVotes: world.lanternVote.totalVotes + totalDelta,
    },
  };
}

export function resolveMockDig(
  world: MockWorldState,
  target: Coord
): { world: MockWorldState; error?: string } {
  const generated = generateTileFromSeed(MOCK_SEED, target.row, target.col);
  const displayAuthor = world.player.hideUsername
    ? 'Anonymous Miner'
    : world.player.username;

  const res = applyDigOutcome(
    world.internalMine,
    world.expedition,
    target,
    generated,
    displayAuthor
  );

  if (!res.ok) {
    return { world, error: res.message };
  }

  const nextBankedGems =
    world.player.bankedGems + res.value.expedition.dayGems;

  return {
    world: {
      ...world,
      internalMine: res.value.mine,
      publicMine: toPublicMineView(res.value.mine),
      expedition: res.value.expedition,
      weeklyGoal: {
        ...world.weeklyGoal,
        currentDepth: res.value.mine.maxDepth,
        unlocked: res.value.mine.maxDepth >= world.weeklyGoal.targetDepth,
      },
      player: {
        ...world.player,
        bankedGems: nextBankedGems,
      },
    },
  };
}

export function resolveMockPlaceSign(
  world: MockWorldState,
  subject: SignSubject,
  direction: SignDirection
): { world: MockWorldState; error?: string } {
  const displayAuthor = world.player.hideUsername
    ? 'Anonymous Miner'
    : world.player.username;
  const signId = `sign-you-${Date.now()}`;
  const res = placeSign(
    world.internalMine,
    world.expedition,
    subject,
    direction,
    displayAuthor,
    signId
  );
  if (!res.ok) {
    return { world, error: res.message };
  }

  return {
    world: {
      ...world,
      internalMine: res.value.mine,
      publicMine: toPublicMineView(res.value.mine),
      expedition: res.value.expedition,
    },
  };
}

export function resolveMockRateSign(
  world: MockWorldState,
  signId: string,
  rating: SignRating
): { world: MockWorldState; error?: string } {
  const res = rateSign(
    world.internalMine,
    world.expedition,
    signId,
    rating,
    world.ratedSignIds
  );
  if (!res.ok) {
    return { world, error: res.message };
  }

  const authorId = res.value.sign.authorId;
  const prevRep = world.authorReputations[authorId] ?? computeReputation(0, 0);
  const nextRep = computeReputation(
    prevRep.guidedCount + (rating === 'guided' ? 1 : 0),
    prevRep.fooledCount + (rating === 'fooled' ? 1 : 0)
  );

  return {
    world: {
      ...world,
      internalMine: res.value.mine,
      publicMine: toPublicMineView(res.value.mine),
      ratedSignIds: [...world.ratedSignIds, signId],
      authorReputations: {
        ...world.authorReputations,
        [authorId]: nextRep,
      },
      legacyFeedback:
        authorId === world.player.playerId
          ? [
              {
                signId,
                signText: formatSignText(
                  res.value.sign.subject,
                  res.value.sign.direction
                ),
                readerId: world.player.playerId,
                readerName: world.player.hideUsername
                  ? 'Anonymous Miner'
                  : world.player.username,
                rating,
                dayKey: MOCK_DAY,
              },
              ...world.legacyFeedback,
            ]
          : world.legacyFeedback,
    },
  };
}
