import { context, reddit, redis } from '@devvit/web/server';
import {
  claimDailyPostSlot,
  ensureMineInitialized,
  getUtcDayKey,
  recordDailyPostId,
  releaseDailyPostSlot,
  type RedisLike,
} from './mineStore.ts';

export const createPost = async (title?: string) => {
  const subredditName = context.subredditName;
  if (!subredditName) {
    throw new Error('subredditName is required in Devvit context');
  }
  const dayKey = getUtcDayKey();
  await ensureMineInitialized(redis, dayKey);
  return await reddit.submitCustomPost({
    subredditName,
    title: title ?? `Tunnel Legacy — Daily Mine (${dayKey})`,
    entry: 'default',
    postData: {
      postType: 'daily',
      dayKey,
    },
  });
};

export const createDailyPostIfNeeded = async (
  store: RedisLike = redis,
  dayKey: string = getUtcDayKey()
): Promise<{ created: boolean; postId?: string }> => {
  const claimed = await claimDailyPostSlot(store, dayKey);
  if (!claimed) {
    return { created: false };
  }

  try {
    const mine = await ensureMineInitialized(store, dayKey);
    const title = `Tunnel Legacy — ${dayKey} (Depth ${mine.maxDepth}m)`;
    const post = await createPost(title);
    await recordDailyPostId(store, dayKey, post.id);
    return { created: true, postId: post.id };
  } catch (err) {
    await releaseDailyPostSlot(store, dayKey).catch(() => undefined);
    throw err;
  }
};
