import type {
  Coord,
  ExpeditionState,
  PlayerReputation,
  PublicMineView,
  RockLayerId,
  SignDirection,
  SignRating,
  SignRecord,
  SignSubject,
} from './game/index.ts';

export type PlayerProfileSummary = {
  playerId: string;
  username: string;
  displayName: string;
  hideUsername: boolean;
  bankedGems: number;
  streak: number;
  tunnelWalksOnYourTiles: number;
  reputation: PlayerReputation;
  subscribed: boolean;
  commentPostedToday: boolean;
};

export type SignFeedbackItem = {
  signId: string;
  signText: string;
  readerId: string;
  readerName: string;
  rating: SignRating;
  dayKey: string;
};

export type WeeklyGoalSummary = {
  weekKey: string;
  currentDepth: number;
  targetDepth: number;
  targetLayerId: RockLayerId;
  targetLayerName: string;
  unlocked: boolean;
};

export type LanternVoteCandidate = {
  coord: Coord;
  votes: number;
  label: string;
};

export type LanternVoteSummary = {
  dayKey: string;
  activeLanternCoord?: Coord;
  userVoteCoord?: Coord;
  candidates: LanternVoteCandidate[];
  totalVotes: number;
};

export type FlairStatusResponse = {
  currentFlairText: string | null;
  hasExistingNonAppFlair: boolean;
  proposedFlairText: string;
  optedIn: boolean;
};

export type CastLanternVoteRequest = {
  coord: Coord;
};

export type ApplyFlairRequest = {
  consent: boolean;
  confirmOverwrite: boolean;
};

export type MineSnapshotResponse = {
  mine: PublicMineView;
  expedition: ExpeditionState;
  player: PlayerProfileSummary;
  ratedSignIds: string[];
  authorReputations: Record<string, PlayerReputation>;
  legacyFeedback: SignFeedbackItem[];
  weeklyGoal: WeeklyGoalSummary;
  lanternVote: LanternVoteSummary;
  minersToday: number;
  dayKey: string;
  isModerator: boolean;
};

export type SetPrivacyRequest = {
  hideUsername: boolean;
};

export type ModRemoveSignRequest = {
  signId: string;
};

export type ModPauseRequest = {
  paused: boolean;
};

export type SubmitStoryCommentRequest = {
  text: string;
};

export type SnapshotActionResponse =
  | {
      status: 'ok';
      snapshot: MineSnapshotResponse;
    }
  | {
      status: 'error';
      message: string;
    };

export type PreviewSummaryResponse = {
  maxDepth: number;
  unlockedLayer: RockLayerId;
  minersToday: number;
  newestSign: SignRecord | null;
  paused: boolean;
};

export type DigRequest = {
  startLiftRow: number;
  path: Coord[];
  target: Coord;
};

export type DigResponse =
  | {
      status: 'ok';
      snapshot: MineSnapshotResponse;
      unlockedNewLiftRow: number | null;
    }
  | {
      status: 'conflict';
      message: string;
      snapshot: MineSnapshotResponse;
    }
  | {
      status: 'error';
      message: string;
    };

export type PlaceSignRequest = {
  subject: SignSubject;
  direction: SignDirection;
};

export type PlaceSignResponse =
  | {
      status: 'ok';
      snapshot: MineSnapshotResponse;
    }
  | {
      status: 'error';
      message: string;
    };

export type RateSignRequest = {
  signId: string;
  rating: SignRating;
  visitedKeys?: string[];
};

export type RateSignResponse =
  | {
      status: 'ok';
      snapshot: MineSnapshotResponse;
    }
  | {
      status: 'error';
      message: string;
    };
