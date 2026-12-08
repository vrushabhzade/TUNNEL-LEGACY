import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ZMember, ZRangeOptions } from '@devvit/redis';
import {
  buildProposedFlairText,
  castLanternVote,
  claimDailyPostSlot,
  getDailyPostId,
  getMineSnapshot,
  getPreviewSummary,
  isAppFlairText,
  markCommentPostedToday,
  markSubscribed,
  modRemoveSign,
  modResetMine,
  modSetPaused,
  performDigTransaction,
  performPlaceSign,
  performRateSign,
  REDIS_KEYS,
  recordDailyPostId,
  releaseDailyPostSlot,
  setPrivacyPreference,
  type RedisLike,
  type TxLike,
} from './mineStore.ts';

class TransactionalRedisMock implements RedisLike {
  private strings = new Map<string, string>();
  private hashes = new Map<string, Map<string, string>>();
  private zsets = new Map<string, Map<string, number>>();
  private versions = new Map<string, number>();
  private onWatchHook: ((keys: string[]) => Promise<void>) | null = null;

  setOnWatchHook(hook: ((keys: string[]) => Promise<void>) | null) {
    this.onWatchHook = hook;
  }

  private bumpVersion(key: string) {
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
  }

  private getVersion(key: string): number {
    return this.versions.get(key) ?? 0;
  }

  private getOrCreateHash(key: string): Map<string, string> {
    let h = this.hashes.get(key);
    if (!h) {
      h = new Map();
      this.hashes.set(key, h);
    }
    return h;
  }

  async get(key: string): Promise<string | undefined> {
    return this.strings.get(key);
  }

  async set(key: string, value: string): Promise<string> {
    this.strings.set(key, value);
    this.bumpVersion(key);
    return 'OK';
  }

  async del(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.strings.delete(key);
      this.hashes.delete(key);
      this.zsets.delete(key);
      this.bumpVersion(key);
    }
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    return this.hashes.get(key)?.get(field);
  }

  async hSet(
    key: string,
    fieldValues: { [field: string]: string }
  ): Promise<number> {
    const h = this.getOrCreateHash(key);
    let added = 0;
    for (const [f, v] of Object.entries(fieldValues)) {
      if (!h.has(f)) added += 1;
      h.set(f, v);
    }
    this.bumpVersion(key);
    return added;
  }

  async hSetNX(key: string, field: string, value: string): Promise<number> {
    const h = this.getOrCreateHash(key);
    if (h.has(field)) return 0;
    h.set(field, value);
    this.bumpVersion(key);
    return 1;
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    const h = this.hashes.get(key);
    const out: Record<string, string> = {};
    if (!h) return out;
    for (const [k, v] of h.entries()) {
      out[k] = v;
    }
    return out;
  }

  async hIncrBy(key: string, field: string, value: number): Promise<number> {
    const h = this.getOrCreateHash(key);
    const next = (Number(h.get(field) ?? '0') || 0) + value;
    h.set(field, String(next));
    this.bumpVersion(key);
    return next;
  }

  async hLen(key: string): Promise<number> {
    return this.hashes.get(key)?.size ?? 0;
  }

  async hDel(key: string, fields: string[]): Promise<number> {
    const h = this.hashes.get(key);
    if (!h) return 0;
    let removed = 0;
    for (const f of fields) {
      if (h.delete(f)) removed += 1;
    }
    this.bumpVersion(key);
    return removed;
  }

  async zAdd(key: string, ...members: ZMember[]): Promise<number> {
    let z = this.zsets.get(key);
    if (!z) {
      z = new Map();
      this.zsets.set(key, z);
    }
    let added = 0;
    for (const m of members) {
      if (!z.has(m.member)) added += 1;
      z.set(m.member, m.score);
    }
    this.bumpVersion(key);
    return added;
  }

  async zRange(
    key: string,
    start: number | string,
    stop: number | string,
    _options?: ZRangeOptions
  ): Promise<{ member: string; score: number }[]> {
    const z = this.zsets.get(key);
    if (!z) return [];
    const sorted = Array.from(z.entries())
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score);
    const len = sorted.length;
    const s = typeof start === 'number' ? (start < 0 ? Math.max(0, len + start) : start) : 0;
    const e = typeof stop === 'number' ? (stop < 0 ? len + stop : stop) : len - 1;
    return sorted.slice(s, e + 1);
  }

  async watch(...keys: string[]): Promise<TxLike> {
    const snapshotVersions = new Map<string, number>();
    for (const k of keys) {
      snapshotVersions.set(k, this.getVersion(k));
    }
    if (this.onWatchHook) {
      await this.onWatchHook(keys);
    }

    const queue: Array<() => Promise<unknown>> = [];
    let multiStarted = false;
    let closed = false;

    return {
      multi: async () => {
        multiStarted = true;
      },
      discard: async () => {
        closed = true;
        queue.length = 0;
      },
      hSet: async (key, fieldValues) => {
        const op = () => this.hSet(key, fieldValues);
        if (multiStarted) {
          queue.push(op);
          return undefined;
        }
        return op();
      },
      hIncrBy: async (key, field, value) => {
        const op = () => this.hIncrBy(key, field, value);
        if (multiStarted) {
          queue.push(op);
          return undefined;
        }
        return op();
      },
      zAdd: async (key, ...members) => {
        const op = () => this.zAdd(key, ...members);
        if (multiStarted) {
          queue.push(op);
          return undefined;
        }
        return op();
      },
      exec: async () => {
        if (closed) return [];
        for (const [k, ver] of snapshotVersions.entries()) {
          if (this.getVersion(k) !== ver) {
            throw new Error('Transaction aborted: watched key changed');
          }
        }
        const results: unknown[] = [];
        for (const op of queue) {
          results.push(await op());
        }
        closed = true;
        return results;
      },
    };
  }
}

const DAY = '2026-12-08';

void describe('Redis mineStore & concurrency', () => {
  void it('initializes mine once and never leaks secretSeed in snapshots or previews', async () => {
    const redis = new TransactionalRedisMock();
    const snap = await getMineSnapshot(redis, 't2_alice', 'Alice', false, DAY);
    const preview = await getPreviewSummary(redis, DAY);

    assert.equal('secretSeed' in snap.mine, false);
    assert.equal(snap.mine.maxDepth, 3);
    assert.equal(preview.maxDepth, 3);
    assert.ok(preview.newestSign !== null);
  });

  void it('handles concurrent digs on the SAME tile: first wins, second keeps turn', async () => {
    const redis = new TransactionalRedisMock();
    await getMineSnapshot(redis, 't2_alice', 'Alice', false, DAY);

    // Barrier ensures both players enter watch() before either calls exec()
    let watchCount = 0;
    let releaseSecond: (() => void) | null = null;
    const bothWatched = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });

    redis.setOnWatchHook(async () => {
      watchCount += 1;
      if (watchCount === 1) {
        await bothWatched;
      } else if (watchCount === 2) {
        releaseSecond?.();
        // Disable barrier for any retry
        redis.setOnWatchHook(null);
      }
    });

    const path = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ];
    const target = { row: 2, col: 2 };

    const [resA, resB] = await Promise.all([
      performDigTransaction(redis, 't2_alice', 'Alice', false, 0, path, target, DAY),
      performDigTransaction(redis, 't2_bob', 'Bob', false, 0, path, target, DAY),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, ['conflict', 'ok']);

    const winner = resA.status === 'ok' ? 't2_alice' : 't2_bob';
    const loser = winner === 't2_alice' ? 't2_bob' : 't2_alice';
    const loserName = loser === 't2_alice' ? 'Alice' : 'Bob';

    // Loser keeps their turn ('exploring') and can dig another adjacent tile
    const loserSnap = await getMineSnapshot(redis, loser, loserName, false, DAY);
    assert.equal(loserSnap.expedition.status, 'exploring');

    const fallbackDig = await performDigTransaction(
      redis,
      loser,
      loserName,
      false,
      0,
      [
        { row: 1, col: 4 },
        { row: 2, col: 4 },
        { row: 2, col: 5 },
        { row: 3, col: 5 },
      ],
      { row: 3, col: 6 },
      DAY
    );
    assert.equal(fallbackDig.status, 'ok');
  });

  void it('auto-retries and commits both when two players race on DIFFERENT tiles', async () => {
    const redis = new TransactionalRedisMock();
    await getMineSnapshot(redis, 't2_alice', 'Alice', false, DAY);

    let watchCount = 0;
    let releaseFirst: (() => void) | null = null;
    const bothWatched = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    redis.setOnWatchHook(async () => {
      watchCount += 1;
      if (watchCount === 1) {
        await bothWatched;
      } else if (watchCount === 2) {
        releaseFirst?.();
        redis.setOnWatchHook(null);
      }
    });

    const [resA, resB] = await Promise.all([
      performDigTransaction(
        redis,
        't2_alice',
        'Alice',
        false,
        0,
        [
          { row: 1, col: 4 },
          { row: 2, col: 4 },
          { row: 2, col: 3 },
        ],
        { row: 2, col: 2 },
        DAY
      ),
      performDigTransaction(
        redis,
        't2_bob',
        'Bob',
        false,
        0,
        [
          { row: 1, col: 4 },
          { row: 2, col: 4 },
          { row: 2, col: 5 },
          { row: 3, col: 5 },
        ],
        { row: 3, col: 6 },
        DAY
      ),
    ]);

    assert.equal(resA.status, 'ok');
    assert.equal(resB.status, 'ok');
  });

  void it('enforces daily limit and persists signs + tested-only ratings', async () => {
    const redis = new TransactionalRedisMock();
    const path = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ];

    const dig = await performDigTransaction(
      redis,
      't2_alice',
      'Alice',
      false,
      0,
      path,
      { row: 2, col: 2 },
      DAY
    );
    assert.equal(dig.status, 'ok');

    // Second dig same day fails
    const dig2 = await performDigTransaction(
      redis,
      't2_alice',
      'Alice',
      false,
      0,
      path,
      { row: 3, col: 1 },
      DAY
    );
    assert.equal(dig2.status, 'error');

    // Place sign
    const signRes = await performPlaceSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'Gems',
      'below',
      DAY
    );
    assert.equal(signRes.status, 'ok');

    // Alice tested foreman-sign-1 at (2,3) by digging (2,2); can rate once
    const rate1 = await performRateSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'foreman-sign-1',
      'guided',
      [],
      DAY
    );
    assert.equal(rate1.status, 'ok');

    // Second rating on same sign fails
    const rate2 = await performRateSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'foreman-sign-1',
      'fooled',
      [],
      DAY
    );
    assert.equal(rate2.status, 'error');
  });

  void it('tracks legacy feedback, privacy masking, and moderator controls', async () => {
    const redis = new TransactionalRedisMock();
    // Alice digs (2, 2) and leaves a sign at (2, 3) pointing below to (3, 3) (which is already revealed)
    const pathTo23 = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ];
    const digA = await performDigTransaction(
      redis,
      't2_alice',
      'Alice',
      false,
      0,
      pathTo23,
      { row: 2, col: 2 },
      DAY
    );
    assert.equal(digA.status, 'ok');

    const signA = await performPlaceSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'Nothing',
      'below',
      DAY
    );
    assert.equal(signA.status, 'ok');
    if (signA.status !== 'ok') return;

    const aliceSign = signA.snapshot.mine.signs.find(
      (s) => !s.isForeman && s.authorName === 'Alice'
    );
    assert.ok(aliceSign);
    if (!aliceSign) return;

    // Bob walks through Alice's tile (2, 2) and tests Alice's sign at (2, 3)
    const bobPath = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
      { row: 2, col: 2 },
    ];
    const digB = await performDigTransaction(
      redis,
      't2_bob',
      'Bob',
      false,
      0,
      bobPath,
      { row: 2, col: 1 },
      DAY
    );
    assert.equal(digB.status, 'ok');

    const rateByBob = await performRateSign(
      redis,
      't2_bob',
      'Bob',
      false,
      aliceSign.id,
      'guided',
      [],
      DAY
    );
    assert.equal(rateByBob.status, 'ok');

    // Alice's Legacy shows 1 miner walked her tunnel and Bob was guided by her sign
    const aliceSnap = await getMineSnapshot(redis, 't2_alice', 'Alice', false, DAY);
    assert.equal(aliceSnap.player.tunnelWalksOnYourTiles, 1);
    assert.equal(aliceSnap.legacyFeedback.length, 1);
    assert.equal(aliceSnap.legacyFeedback[0]?.readerName, 'Bob');
    assert.equal(aliceSnap.legacyFeedback[0]?.rating, 'guided');

    // Privacy: Alice hides username -> her tile & sign now read 'Anonymous Miner'
    const hiddenRes = await setPrivacyPreference(
      redis,
      't2_alice',
      'Alice',
      false,
      true,
      DAY
    );
    assert.equal(hiddenRes.status, 'ok');
    if (hiddenRes.status !== 'ok') return;
    assert.equal(hiddenRes.snapshot.player.displayName, 'Anonymous Miner');
    assert.equal(
      hiddenRes.snapshot.mine.tiles['2:2']?.dugByName,
      'Anonymous Miner'
    );
    assert.equal(
      hiddenRes.snapshot.mine.signs.find((s) => s.id === aliceSign.id)?.authorName,
      'Anonymous Miner'
    );

    // Non-moderator cannot run mod actions
    const nonModPause = await modSetPaused(redis, 't2_bob', 'Bob', false, true, DAY);
    assert.equal(nonModPause.status, 'error');

    // Moderator removes Alice's sign and pauses mine
    const modRem = await modRemoveSign(
      redis,
      't2_mod',
      'ModUser',
      true,
      aliceSign.id,
      DAY
    );
    assert.equal(modRem.status, 'ok');
    if (modRem.status === 'ok') {
      assert.equal(
        modRem.snapshot.mine.signs.some((s) => s.id === aliceSign.id),
        false
      );
    }

    const pausedRes = await modSetPaused(redis, 't2_mod', 'ModUser', true, true, DAY);
    assert.equal(pausedRes.status, 'ok');

    const blockedDig = await performDigTransaction(
      redis,
      't2_charlie',
      'Charlie',
      false,
      0,
      pathTo23,
      { row: 1, col: 3 },
      DAY
    );
    assert.equal(blockedDig.status, 'error');

    // Moderator resets mine -> back to starter depth 3, unpaused, fresh seed
    const resetRes = await modResetMine(redis, 't2_mod', 'ModUser', true, DAY);
    assert.equal(resetRes.status, 'ok');
    if (resetRes.status === 'ok') {
      assert.equal(resetRes.snapshot.mine.maxDepth, 3);
      assert.equal(resetRes.snapshot.mine.paused, false);
      assert.equal(resetRes.snapshot.mine.signs.length, 3);
    }
  });

  void it('deduplicates daily posts, tracks multi-day streaks, and records comment/subscribe flags', async () => {
    const redis = new TransactionalRedisMock();

    // Concurrent daily post slot claims on the same day -> only 1 wins
    const [claim1, claim2] = await Promise.all([
      claimDailyPostSlot(redis, '2026-12-08'),
      claimDailyPostSlot(redis, '2026-12-08'),
    ]);
    assert.notEqual(claim1, claim2);
    await recordDailyPostId(redis, '2026-12-08', 't3_post1');
    assert.equal(await getDailyPostId(redis, '2026-12-08'), 't3_post1');

    // Releasing slot (e.g., on failure) allows retry
    await releaseDailyPostSlot(redis, '2026-12-09');
    assert.equal(await claimDailyPostSlot(redis, '2026-12-09'), true);

    // Day 1 expedition -> streak 1
    const path = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ];
    await performDigTransaction(
      redis,
      't2_alice',
      'Alice',
      false,
      0,
      path,
      { row: 2, col: 2 },
      '2026-12-08'
    );
    const s1 = await performPlaceSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'Gems',
      'below',
      '2026-12-08'
    );
    assert.equal(s1.status, 'ok');
    if (s1.status === 'ok') assert.equal(s1.snapshot.player.streak, 1);

    // Comment & Subscribe flags
    const commented = await markCommentPostedToday(
      redis,
      't2_alice',
      'Alice',
      false,
      '2026-12-08'
    );
    assert.equal(commented.player.commentPostedToday, true);
    const subbed = await markSubscribed(
      redis,
      't2_alice',
      'Alice',
      false,
      '2026-12-08'
    );
    assert.equal(subbed.player.subscribed, true);

    // Day 2 consecutive -> streak becomes 2, commentPostedToday resets
    await performDigTransaction(
      redis,
      't2_alice',
      'Alice',
      false,
      0,
      path,
      { row: 1, col: 3 },
      '2026-12-09'
    );
    const s2 = await performPlaceSign(
      redis,
      't2_alice',
      'Alice',
      false,
      'Nothing',
      'left',
      '2026-12-09'
    );
    assert.equal(s2.status, 'ok');
    if (s2.status === 'ok') {
      assert.equal(s2.snapshot.player.streak, 2);
      assert.equal(s2.snapshot.player.commentPostedToday, false);
    }

    // Skipped Day 3 (2026-12-10), checking on Day 4 (2026-12-11) -> lapsed streak reads 0
    const lapsed = await getMineSnapshot(
      redis,
      't2_alice',
      'Alice',
      false,
      '2026-12-11'
    );
    assert.equal(lapsed.player.streak, 0);
  });

  void it('tallies daily lantern votes, promotes winner next day, tracks weekly goal & flair guards', async () => {
    const redis = new TransactionalRedisMock();
    await getMineSnapshot(redis, 't2_alice', 'Alice', false, '2026-12-08');

    // Cannot vote on unrevealed tile
    const badVote = await castLanternVote(
      redis,
      't2_alice',
      'Alice',
      false,
      { row: 10, col: 4 },
      '2026-12-08'
    );
    assert.equal(badVote.status, 'error');

    // Alice votes (2, 4), then switches vote to (3, 5); Bob votes (3, 5)
    await castLanternVote(
      redis,
      't2_alice',
      'Alice',
      false,
      { row: 2, col: 4 },
      '2026-12-08'
    );
    const switched = await castLanternVote(
      redis,
      't2_alice',
      'Alice',
      false,
      { row: 3, col: 5 },
      '2026-12-08'
    );
    assert.equal(switched.status, 'ok');
    const bobVote = await castLanternVote(
      redis,
      't2_bob',
      'Bob',
      false,
      { row: 3, col: 5 },
      '2026-12-08'
    );
    assert.equal(bobVote.status, 'ok');
    if (bobVote.status === 'ok') {
      assert.equal(bobVote.snapshot.lanternVote.totalVotes, 2);
      const top = bobVote.snapshot.lanternVote.candidates[0];
      assert.deepEqual(top?.coord, { row: 3, col: 5 });
      assert.equal(top?.votes, 2);
    }

    // Next day (2026-12-09) promotes (3, 5) to active lanternCoord
    const nextDaySnap = await getMineSnapshot(
      redis,
      't2_alice',
      'Alice',
      false,
      '2026-12-09'
    );
    assert.deepEqual(nextDaySnap.mine.lanternCoord, { row: 3, col: 5 });
    assert.deepEqual(nextDaySnap.lanternVote.activeLanternCoord, {
      row: 3,
      col: 5,
    });

    // Weekly goal starts targeting 20m (Copper Vein) and unlocks when reached
    assert.equal(nextDaySnap.weeklyGoal.targetDepth, 20);
    assert.equal(nextDaySnap.weeklyGoal.unlocked, false);

    // Pre-dig down to row 19 so digging row 20 hits weekly goal
    for (let r = 3; r <= 19; r += 1) {
      await redis.hSet(REDIS_KEYS.tiles, {
        [`${r}:4`]: JSON.stringify({
          row: r,
          col: 4,
          outcome: 'empty',
          gems: 0,
          dugById: 'foreman',
          dugByName: 'Foreman',
          dugAtDay: '2026-12-09',
          walkCount: 0,
        }),
      });
    }
    await redis.hSet(REDIS_KEYS.meta, { maxDepth: '19' });

    const deepWalk = Array.from({ length: 9 }, (_, i) => ({
      row: 11 + i,
      col: 4,
    }));
    const dig20 = await performDigTransaction(
      redis,
      't2_charlie',
      'Charlie',
      false,
      10,
      deepWalk,
      { row: 20, col: 4 },
      '2026-12-09'
    );
    assert.equal(dig20.status, 'ok');
    if (dig20.status === 'ok') {
      assert.equal(dig20.snapshot.weeklyGoal.unlocked, true);
      assert.equal(dig20.snapshot.mine.unlockedLayer, 1);
    }

    // Flair helpers
    const appFlair = buildProposedFlairText(3, 'Honest Guide');
    assert.equal(isAppFlairText(appFlair), true);
    assert.equal(isAppFlairText('OG Subreddit Flair'), false);
  });
});
