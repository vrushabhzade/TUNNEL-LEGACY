import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  ApplyFlairRequest,
  CastLanternVoteRequest,
  DigRequest,
  FlairStatusResponse,
  MineSnapshotResponse,
  ModPauseRequest,
  ModRemoveSignRequest,
  PlaceSignRequest,
  PreviewSummaryResponse,
  RateSignRequest,
  SetPrivacyRequest,
  SubmitStoryCommentRequest,
} from '../../shared/api.ts';
import type {
  Coord,
  SignDirection,
  SignRating,
  SignSubject,
} from '../../shared/game/index.ts';
import {
  buildProposedFlairText,
  castLanternVote,
  getMineSnapshot,
  getPlayerFlairOptIn,
  getPreviewSummary,
  isAppFlairText,
  markCommentPostedToday,
  markPlayerFlairOptIn,
  markSubscribed,
  modRemoveSign,
  modResetMine,
  modSetPaused,
  performDigTransaction,
  performPlaceSign,
  performRateSign,
  setPrivacyPreference,
} from '../core/mineStore.ts';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

async function resolvePlayerContext(): Promise<{
  userId: string | null;
  username: string;
  isModerator: boolean;
}> {
  const userId = context.userId ?? null;
  if (!userId) {
    return { userId: null, username: 'Guest Miner', isModerator: false };
  }

  let username = context.username ?? '';
  if (!username) {
    try {
      username = (await reddit.getCurrentUsername()) ?? '';
    } catch {
      username = '';
    }
  }
  if (!username) {
    username = 'Miner';
  }

  let isModerator = false;
  if (context.subredditName && username !== 'Miner') {
    try {
      const mods = await reddit
        .getModerators({
          subredditName: context.subredditName,
          username,
        })
        .all();
      isModerator = mods.length > 0;
    } catch {
      isModerator = false;
    }
  }

  return { userId, username, isModerator };
}

function isValidCoord(val: unknown): val is Coord {
  if (typeof val !== 'object' || val === null) return false;
  if (!('row' in val) || !('col' in val)) return false;
  return (
    typeof val.row === 'number' &&
    typeof val.col === 'number' &&
    Number.isInteger(val.row) &&
    Number.isInteger(val.col)
  );
}

function isValidSubject(val: unknown): val is SignSubject {
  return val === 'Gems' || val === 'Danger' || val === 'Nothing';
}

function isValidDirection(val: unknown): val is SignDirection {
  return val === 'left' || val === 'right' || val === 'below';
}

function isValidRating(val: unknown): val is SignRating {
  return val === 'guided' || val === 'fooled';
}

api.get('/preview', async (c) => {
  try {
    const preview: PreviewSummaryResponse = await getPreviewSummary(redis);
    return c.json(preview, 200);
  } catch (error) {
    console.error('Preview error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Failed to load mine preview' },
      500
    );
  }
});

api.get('/state', async (c) => {
  try {
    const { userId, username, isModerator } = await resolvePlayerContext();
    const effectiveUserId = userId ?? 'anon-viewer';
    const snapshot: MineSnapshotResponse = await getMineSnapshot(
      redis,
      effectiveUserId,
      username,
      isModerator
    );
    return c.json(snapshot, 200);
  } catch (error) {
    console.error('State error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Failed to load mine state' },
      500
    );
  }
});

api.post('/dig', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to dig in the mine.' },
      401
    );
  }

  let body: DigRequest;
  try {
    body = await c.req.json<DigRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (
    typeof body.startLiftRow !== 'number' ||
    !Array.isArray(body.path) ||
    !body.path.every(isValidCoord) ||
    !isValidCoord(body.target)
  ) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid dig coordinates or path.' },
      400
    );
  }

  const result = await performDigTransaction(
    redis,
    userId,
    username,
    isModerator,
    body.startLiftRow,
    body.path,
    body.target
  );

  if (result.status === 'conflict') {
    return c.json(result, 409);
  }
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

api.post('/sign', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to leave a sign.' },
      401
    );
  }

  let body: PlaceSignRequest;
  try {
    body = await c.req.json<PlaceSignRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (!isValidSubject(body.subject) || !isValidDirection(body.direction)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Only preset sign phrases are allowed.' },
      400
    );
  }

  const result = await performPlaceSign(
    redis,
    userId,
    username,
    isModerator,
    body.subject,
    body.direction
  );
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

api.post('/sign/rate', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to rate signs.' },
      401
    );
  }

  let body: RateSignRequest;
  try {
    body = await c.req.json<RateSignRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (typeof body.signId !== 'string' || !isValidRating(body.rating)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid sign rating.' },
      400
    );
  }

  const visitedKeys = Array.isArray(body.visitedKeys)
    ? body.visitedKeys.filter((k): k is string => typeof k === 'string')
    : [];

  const result = await performRateSign(
    redis,
    userId,
    username,
    isModerator,
    body.signId,
    body.rating,
    visitedKeys
  );
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

api.post('/privacy', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to change privacy settings.' },
      401
    );
  }

  let body: SetPrivacyRequest;
  try {
    body = await c.req.json<SetPrivacyRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (typeof body.hideUsername !== 'boolean') {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'hideUsername must be a boolean.' },
      400
    );
  }

  const result = await setPrivacyPreference(
    redis,
    userId,
    username,
    isModerator,
    body.hideUsername
  );
  return c.json(result, 200);
});

api.post('/mod/remove-sign', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId || !isModerator) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Moderator access required.' },
      403
    );
  }

  let body: ModRemoveSignRequest;
  try {
    body = await c.req.json<ModRemoveSignRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (typeof body.signId !== 'string' || body.signId.length === 0) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'signId is required.' },
      400
    );
  }

  const result = await modRemoveSign(
    redis,
    userId,
    username,
    isModerator,
    body.signId
  );
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

api.post('/mod/pause', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId || !isModerator) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Moderator access required.' },
      403
    );
  }

  let body: ModPauseRequest;
  try {
    body = await c.req.json<ModPauseRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (typeof body.paused !== 'boolean') {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'paused must be a boolean.' },
      400
    );
  }

  const result = await modSetPaused(
    redis,
    userId,
    username,
    isModerator,
    body.paused
  );
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

function isPostThingId(id: string | undefined): id is `t3_${string}` {
  return typeof id === 'string' && id.startsWith('t3_');
}

api.post('/mod/reset', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId || !isModerator) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Moderator access required.' },
      403
    );
  }

  const result = await modResetMine(redis, userId, username, isModerator);
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

api.post('/comment', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to post a comment.' },
      401
    );
  }
  const postId = context.postId;
  if (!isPostThingId(postId)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Missing post context for comment.' },
      400
    );
  }

  let body: SubmitStoryCommentRequest;
  try {
    body = await c.req.json<SubmitStoryCommentRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  const trimmed = typeof body.text === 'string' ? body.text.trim() : '';
  if (trimmed.length === 0 || trimmed.length > 500) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'Story comment must be between 1 and 500 characters.',
      },
      400
    );
  }

  const current = await getMineSnapshot(redis, userId, username, isModerator);
  if (current.expedition.status !== 'completed') {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'Finish today’s expedition and leave a sign before commenting.',
      },
      400
    );
  }
  if (current.player.commentPostedToday) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You already posted today’s story comment.' },
      400
    );
  }

  try {
    await reddit.submitComment({
      id: postId,
      text: trimmed,
      runAs: 'USER',
    });
  } catch (error) {
    console.error('submitComment error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message:
          'Could not post comment as your Reddit account (permission denied or unavailable).',
      },
      403
    );
  }

  const snapshot = await markCommentPostedToday(
    redis,
    userId,
    username,
    isModerator
  );
  return c.json({ status: 'ok', snapshot }, 200);
});

api.post('/subscribe', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to Reddit to subscribe.' },
      401
    );
  }

  try {
    await reddit.subscribeToCurrentSubreddit();
  } catch (error) {
    console.error('subscribeToCurrentSubreddit error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message:
          'Could not subscribe automatically (permission denied or unavailable).',
      },
      403
    );
  }

  const snapshot = await markSubscribed(redis, userId, username, isModerator);
  return c.json({ status: 'ok', snapshot }, 200);
});

api.post('/lantern/vote', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to vote on tomorrow’s lantern.' },
      401
    );
  }

  let body: CastLanternVoteRequest;
  try {
    body = await c.req.json<CastLanternVoteRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (!isValidCoord(body.coord)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid tunnel coordinate.' },
      400
    );
  }

  const result = await castLanternVote(
    redis,
    userId,
    username,
    isModerator,
    body.coord
  );
  if (result.status === 'error') {
    return c.json(result, 400);
  }
  return c.json(result, 200);
});

async function fetchCurrentFlairText(
  username: string,
  subredditName: string
): Promise<string | null> {
  try {
    const user = await reddit.getUserByUsername(username);
    const existing = user
      ? await user.getUserFlairBySubreddit(subredditName)
      : undefined;
    return existing?.flairText?.trim() || null;
  } catch {
    return null;
  }
}

api.get('/flair/status', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId || !context.subredditName || username === 'Miner') {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to check flair status.' },
      401
    );
  }

  const [snapshot, optedIn, currentFlairText] = await Promise.all([
    getMineSnapshot(redis, userId, username, isModerator),
    getPlayerFlairOptIn(redis, userId),
    fetchCurrentFlairText(username, context.subredditName),
  ]);

  const proposedFlairText = buildProposedFlairText(
    snapshot.player.streak,
    snapshot.player.reputation.label
  );
  const hasExistingNonAppFlair =
    currentFlairText !== null && !isAppFlairText(currentFlairText);

  const response: FlairStatusResponse = {
    currentFlairText,
    hasExistingNonAppFlair,
    proposedFlairText,
    optedIn,
  };
  return c.json(response, 200);
});

api.post('/flair/apply', async (c) => {
  const { userId, username, isModerator } = await resolvePlayerContext();
  if (!userId || !context.subredditName || username === 'Miner') {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Sign in to set flair.' },
      401
    );
  }

  let body: ApplyFlairRequest;
  try {
    body = await c.req.json<ApplyFlairRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid request body.' },
      400
    );
  }

  if (body.consent !== true) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'Explicit opt-in consent is required before setting flair.',
      },
      400
    );
  }

  const currentFlairText = await fetchCurrentFlairText(
    username,
    context.subredditName
  );
  const hasExistingNonAppFlair =
    currentFlairText !== null && !isAppFlairText(currentFlairText);

  if (hasExistingNonAppFlair && body.confirmOverwrite !== true) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: `You already have subreddit flair ("${currentFlairText}"). Confirm overwrite first.`,
      },
      409
    );
  }

  const snapshot = await getMineSnapshot(redis, userId, username, isModerator);
  const proposedFlairText = buildProposedFlairText(
    snapshot.player.streak,
    snapshot.player.reputation.label
  );

  try {
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text: proposedFlairText,
      backgroundColor: '#5c3a21',
      textColor: 'light',
    });
  } catch (error) {
    console.error('setUserFlair error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message:
          'Could not update subreddit flair (app may lack moderator flair permission).',
      },
      403
    );
  }

  await markPlayerFlairOptIn(redis, userId, proposedFlairText);
  const response: FlairStatusResponse = {
    currentFlairText: proposedFlairText,
    hasExistingNonAppFlair: false,
    proposedFlairText,
    optedIn: true,
  };
  return c.json(response, 200);
});
