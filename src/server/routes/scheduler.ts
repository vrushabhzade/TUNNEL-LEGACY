import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { createDailyPostIfNeeded } from '../core/post.ts';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const _req = await c.req.json<TaskRequest>();
    void _req;
    await createDailyPostIfNeeded();
    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error('Daily post scheduler error:', error);
    return c.json({ status: 'error' }, 500);
  }
});
