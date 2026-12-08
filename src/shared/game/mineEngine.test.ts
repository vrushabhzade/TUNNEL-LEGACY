import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_LAMP_OIL,
  LANTERN_BONUS_OIL,
  LIFT_COLUMN,
  MINE_COLUMNS,
  applyDigOutcome,
  canRateSign,
  computeReputation,
  coordKey,
  createStarterMine,
  findShortestPath,
  formatSignText,
  generateTileFromSeed,
  getSignTargetCoord,
  getUnlockedLiftRows,
  placeSign,
  rateSign,
  rideLift,
  startExpedition,
  stepExpedition,
  toPublicMineView,
  validateWalkSequence,
  type Coord,
  type GeneratedTile,
} from './index.ts';

const DAY_1 = '2026-12-08';
const TEST_SEED = 'tunnel-legacy-secret-seed-001';

void describe('Tunnel Legacy game engine', () => {
  void it('creates a 9-column starter mine with Foreman signs matching real seeded tiles', () => {
    const mine = createStarterMine(TEST_SEED, DAY_1);
    assert.equal(MINE_COLUMNS, 9);
    assert.ok(mine.tiles[coordKey(0, LIFT_COLUMN)]);
    assert.equal(mine.tiles[coordKey(0, LIFT_COLUMN)]?.outcome, 'lift');
    assert.equal(mine.maxDepth, 3);

    const foremanSigns = Object.values(mine.signs).filter((s) => s.isForeman);
    assert.equal(foremanSigns.length, 3);

    for (const sign of foremanSigns) {
      assert.equal(sign.authorName, 'Foreman');
      const target = getSignTargetCoord(sign);
      const realTile = generateTileFromSeed(TEST_SEED, target.row, target.col);
      const expectedSubject =
        realTile.outcome === 'gems' || realTile.outcome === 'relic'
          ? 'Gems'
          : realTile.outcome === 'gas' || realTile.outcome === 'cave_in'
            ? 'Danger'
            : 'Nothing';
      assert.equal(sign.subject, expectedSubject);
    }
  });

  void it('generates deterministic tiles from secret seed and yields all outcome types', () => {
    const a = generateTileFromSeed(TEST_SEED, 12, 3);
    const b = generateTileFromSeed(TEST_SEED, 12, 3);
    assert.deepEqual(a, b);

    const seen = new Set<string>();
    for (let r = 1; r <= 70; r += 1) {
      for (let c = 0; c < MINE_COLUMNS; c += 1) {
        const tile = generateTileFromSeed(TEST_SEED, r, c);
        seen.add(tile.outcome);
        if (tile.outcome === 'gems') {
          assert.ok(tile.gems >= 1);
        }
        if (tile.outcome === 'relic') {
          assert.ok(tile.relicId && tile.relicName);
          assert.equal(tile.relicName?.split(' ').length, 3);
        }
      }
    }
    assert.deepEqual(
      [...seen].sort(),
      ['cave_in', 'empty', 'gas', 'gems', 'relic']
    );
  });

  void it('starts expedition with 20 lamp oil, deducts 1 oil per step, and enforces bounds/revealed rules', () => {
    const mine = createStarterMine(TEST_SEED, DAY_1);
    let exp = startExpedition(mine, 'u1', DAY_1);
    assert.equal(exp.oilRemaining, BASE_LAMP_OIL);
    assert.deepEqual(exp.position, { row: 0, col: 4 });

    // Cannot step onto unrevealed tile
    const badStep = stepExpedition(mine, exp, { row: 0, col: 5 });
    assert.equal(badStep.ok, false);
    if (!badStep.ok) assert.equal(badStep.code, 'TILE_UNREVEALED');

    // Step down into (1, 4)
    const step1 = stepExpedition(mine, exp, { row: 1, col: 4 });
    assert.equal(step1.ok, true);
    if (!step1.ok) return;
    exp = step1.value;
    assert.equal(exp.oilRemaining, BASE_LAMP_OIL - 1);
    assert.deepEqual(exp.position, { row: 1, col: 4 });

    // Cannot jump diagonally to (2, 3)
    const diag = stepExpedition(mine, exp, { row: 2, col: 3 });
    assert.equal(diag.ok, false);
    if (!diag.ok) assert.equal(diag.code, 'NOT_ADJACENT');
  });

  void it('rejects walking beyond 20 oil and supports BFS shortest path', () => {
    let mine = createStarterMine(TEST_SEED, DAY_1);
    // Carve a 22-tile horizontal-zig-zag corridor down from (3, 5)
    let row = 4;
    for (let i = 0; i < 22; i += 1) {
      mine = {
        ...mine,
        maxDepth: row,
        tiles: {
          ...mine.tiles,
          [coordKey(row, 5)]: {
            row,
            col: 5,
            outcome: 'empty',
            gems: 0,
            dugById: 'other',
            dugByName: 'Other',
            dugAtDay: DAY_1,
            walkCount: 0,
          },
        },
      };
      row += 1;
    }

    // Without using row 10/20 lifts, walking from (0,4) to (22,5) exceeds 20 oil
    const unreachable = findShortestPath(
      mine,
      { row: 0, col: 4 },
      { row: 22, col: 5 },
      BASE_LAMP_OIL
    );
    assert.equal(unreachable, null);

    // Reaching (10, 5) from (0, 4) takes 11 steps (<= 20)
    const reachable = findShortestPath(
      mine,
      { row: 0, col: 4 },
      { row: 10, col: 5 },
      BASE_LAMP_OIL
    );
    assert.ok(reachable !== null);
    assert.equal(reachable?.length, 11);
  });

  void it('unlocks lift stops every 10 rows and lets players ride them for 0 oil', () => {
    let mine = createStarterMine(TEST_SEED, DAY_1);
    // Carve down to row 9 at col 4, then dig row 10
    for (let r = 3; r <= 9; r += 1) {
      mine.tiles[coordKey(r, 4)] = {
        row: r,
        col: 4,
        outcome: 'empty',
        gems: 0,
        dugById: 'pioneer',
        dugByName: 'Pioneer',
        dugAtDay: DAY_1,
        walkCount: 0,
      };
    }
    mine.maxDepth = 9;
    assert.deepEqual(getUnlockedLiftRows(mine.maxDepth), [0]);

    const walked = validateWalkSequence(mine, 'u2', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 3, col: 4 },
      { row: 4, col: 4 },
      { row: 5, col: 4 },
      { row: 6, col: 4 },
      { row: 7, col: 4 },
      { row: 8, col: 4 },
      { row: 9, col: 4 },
    ]);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;

    // Dig (10, 3) from (9, 4)? Must be adjacent, so dig (10, 4) or dig (9, 3) then (10, 3)
    // Let's dig (10, 4) directly:
    const safeGen: GeneratedTile = { outcome: 'gems', gems: 3 };
    const dug = applyDigOutcome(mine, walked.value, { row: 10, col: 4 }, safeGen, 'u2Name');
    assert.equal(dug.ok, true);
    if (!dug.ok) return;

    mine = dug.value.mine;
    assert.equal(dug.value.unlockedNewLiftRow, 10);
    assert.deepEqual(getUnlockedLiftRows(mine.maxDepth), [0, 10]);

    // A new player immediately starts at deepest unlocked lift row 10 with full 20 oil
    let newcomerExp = startExpedition(mine, 'u3', DAY_1);
    assert.deepEqual(newcomerExp.position, { row: 10, col: 4 });
    assert.equal(newcomerExp.oilRemaining, BASE_LAMP_OIL);

    // Riding lift back to row 0 costs 0 oil
    const liftBack = rideLift(mine, newcomerExp, 0);
    assert.equal(liftBack.ok, true);
    if (!liftBack.ok) return;
    newcomerExp = liftBack.value;
    assert.deepEqual(newcomerExp.position, { row: 0, col: 4 });
    assert.equal(newcomerExp.oilRemaining, BASE_LAMP_OIL);
  });

  void it('auto-carves lift landing at (10, 4) when depth 10 is reached in another column', () => {
    const mine = createStarterMine(TEST_SEED, DAY_1);
    for (let r = 3; r <= 9; r += 1) {
      mine.tiles[coordKey(r, 2)] = {
        row: r,
        col: 2,
        outcome: 'empty',
        gems: 0,
        dugById: 'pioneer',
        dugByName: 'Pioneer',
        dugAtDay: DAY_1,
        walkCount: 0,
      };
    }
    mine.maxDepth = 9;

    const walked = validateWalkSequence(mine, 'u2', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
      { row: 3, col: 3 },
      { row: 3, col: 2 },
      { row: 4, col: 2 },
      { row: 5, col: 2 },
      { row: 6, col: 2 },
      { row: 7, col: 2 },
      { row: 8, col: 2 },
      { row: 9, col: 2 },
    ]);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;

    const dug = applyDigOutcome(
      mine,
      walked.value,
      { row: 10, col: 2 },
      { outcome: 'empty', gems: 0 },
      'MinerTwo'
    );
    assert.equal(dug.ok, true);
    if (!dug.ok) return;

    assert.equal(dug.value.unlockedNewLiftRow, 10);
    assert.equal(dug.value.mine.tiles[coordKey(10, 4)]?.outcome, 'lift');
  });

  void it('applies lantern oil bonus once per expedition', () => {
    const mine = createStarterMine(TEST_SEED, DAY_1);
    mine.lanternCoord = { row: 2, col: 4 };
    const walked = validateWalkSequence(mine, 'u4', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 1, col: 4 },
      { row: 2, col: 4 },
    ]);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    assert.equal(walked.value.lanternBonusClaimed, true);
    assert.equal(walked.value.maxOil, BASE_LAMP_OIL + LANTERN_BONUS_OIL);
    assert.equal(
      walked.value.oilRemaining,
      BASE_LAMP_OIL + LANTERN_BONUS_OIL - 4
    );
  });

  void it('loses day gems on hazard but still allows leaving one sign; credits tunnel walks once', () => {
    let mine = createStarterMine(TEST_SEED, DAY_1);
    // Add a player-dug tile at (3, 4) so u2 can walk on it and credit u1
    mine.tiles[coordKey(3, 4)] = {
      row: 3,
      col: 4,
      outcome: 'empty',
      gems: 0,
      dugById: 'u1',
      dugByName: 'Alice',
      dugAtDay: DAY_1,
      walkCount: 0,
    };

    const path: Coord[] = [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 3, col: 4 },
      { row: 2, col: 4 },
      { row: 3, col: 4 }, // revisit (3,4) — should only count once!
    ];
    const walked = validateWalkSequence(mine, 'u2', DAY_1, 0, path);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;

    // Give expedition 2 pocket gems to ensure hazard zeroes dayGems
    const expWithCarry = { ...walked.value, dayGems: 2 };
    const hazardRes = applyDigOutcome(
      mine,
      expWithCarry,
      { row: 4, col: 4 },
      { outcome: 'gas', gems: 0 },
      'Bob'
    );
    assert.equal(hazardRes.ok, true);
    if (!hazardRes.ok) return;

    mine = hazardRes.value.mine;
    const exp = hazardRes.value.expedition;
    assert.equal(exp.dayGems, 0);
    assert.equal(exp.status, 'dug_awaiting_sign');
    assert.equal(mine.tiles[coordKey(3, 4)]?.walkCount, 1);

    // Cannot dig twice in the same day
    const secondDig = applyDigOutcome(
      mine,
      exp,
      { row: 3, col: 5 },
      { outcome: 'gems', gems: 2 },
      'Bob'
    );
    assert.equal(secondDig.ok, false);
    if (!secondDig.ok) assert.equal(secondDig.code, 'ALREADY_DUG_TODAY');

    // Can leave ONE sign even after failing
    const signRes = placeSign(mine, exp, 'Danger', 'below', 'Bob', 'sign-bob-1');
    assert.equal(signRes.ok, true);
    if (!signRes.ok) return;

    assert.equal(
      formatSignText(signRes.value.sign.subject, signRes.value.sign.direction),
      'Danger below'
    );
    assert.equal(signRes.value.expedition.status, 'completed');

    // Cannot leave a second sign
    const secondSign = placeSign(
      signRes.value.mine,
      signRes.value.expedition,
      'Gems',
      'left',
      'Bob',
      'sign-bob-2'
    );
    assert.equal(secondSign.ok, false);
    if (!secondSign.ok) assert.equal(secondSign.code, 'SIGN_NOT_ALLOWED');
  });

  void it('prevents two players from digging the same tile and preserves second player turn', () => {
    const mine = createStarterMine(TEST_SEED, DAY_1);
    const exp1 = validateWalkSequence(mine, 'u1', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ]);
    const exp2 = validateWalkSequence(mine, 'u2', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ]);
    assert.ok(exp1.ok && exp2.ok);
    if (!exp1.ok || !exp2.ok) return;

    const first = applyDigOutcome(
      mine,
      exp1.value,
      { row: 2, col: 2 },
      { outcome: 'gems', gems: 2 },
      'Alice'
    );
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const second = applyDigOutcome(
      first.value.mine,
      exp2.value,
      { row: 2, col: 2 },
      { outcome: 'gems', gems: 2 },
      'Bob'
    );
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.equal(second.code, 'TILE_ALREADY_REVEALED');
    }
    // Second player's expedition remains 'exploring' so they keep their turn
    assert.equal(exp2.value.status, 'exploring');
  });

  void it('enforces sign testing before rating, prevents self-rating and duplicate ratings, and computes reputation', () => {
    let mine = createStarterMine(TEST_SEED, DAY_1);

    // Reader u1 has NOT tested foreman-sign-1 (at (2,3) pointing left to (2,2)) because (2,2) is still unrevealed
    const exp1 = validateWalkSequence(mine, 'u1', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 3 },
    ]);
    assert.ok(exp1.ok);
    if (!exp1.ok) return;

    const beforeReveal = canRateSign(mine, exp1.value, 'foreman-sign-1', []);
    assert.equal(beforeReveal.ok, false);
    if (!beforeReveal.ok) assert.equal(beforeReveal.code, 'SIGN_NOT_TESTED');

    // Now u1 digs (2, 2)
    const digRes = applyDigOutcome(
      mine,
      exp1.value,
      { row: 2, col: 2 },
      { outcome: 'gems', gems: 2 },
      'Alice'
    );
    assert.ok(digRes.ok);
    if (!digRes.ok) return;
    mine = digRes.value.mine;

    // Now u1 CAN rate foreman-sign-1 once
    const rated = rateSign(mine, digRes.value.expedition, 'foreman-sign-1', 'guided', []);
    assert.equal(rated.ok, true);
    if (!rated.ok) return;
    assert.equal(rated.value.sign.guidedCount, 1);

    // Cannot rate twice
    const ratedAgain = rateSign(
      rated.value.mine,
      digRes.value.expedition,
      'foreman-sign-1',
      'fooled',
      ['foreman-sign-1']
    );
    assert.equal(ratedAgain.ok, false);
    if (!ratedAgain.ok) assert.equal(ratedAgain.code, 'SIGN_ALREADY_RATED');

    // Author cannot rate own sign
    const aliceSign = placeSign(
      rated.value.mine,
      digRes.value.expedition,
      'Gems',
      'below',
      'Alice',
      'sign-alice'
    );
    assert.ok(aliceSign.ok);
    if (!aliceSign.ok) return;
    const selfRate = canRateSign(
      aliceSign.value.mine,
      aliceSign.value.expedition,
      'sign-alice',
      []
    );
    assert.equal(selfRate.ok, false);
    if (!selfRate.ok) assert.equal(selfRate.code, 'SIGN_OWN');

    // Reputation labels
    assert.equal(computeReputation(2, 0).label, 'Newcomer');
    assert.equal(computeReputation(4, 1).label, 'Honest Guide');
    assert.equal(computeReputation(1, 3).label, 'Trickster');
    assert.equal(computeReputation(2, 2).label, 'Wildcard');
  });

  void it('strips secretSeed and removed signs in public mine view and records relics in museum', () => {
    let mine = createStarterMine(TEST_SEED, DAY_1);
    const exp = validateWalkSequence(mine, 'u5', DAY_1, 0, [
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 2, col: 5 },
      { row: 3, col: 5 },
    ]);
    assert.ok(exp.ok);
    if (!exp.ok) return;

    const relicDig = applyDigOutcome(
      mine,
      exp.value,
      { row: 4, col: 5 },
      {
        outcome: 'relic',
        gems: 2,
        relicId: 'relic-4-5-abc',
        relicName: 'Amber Copper Compass',
      },
      'Eve'
    );
    assert.ok(relicDig.ok);
    if (!relicDig.ok) return;
    mine = relicDig.value.mine;

    // Mark one sign removed
    mine.signs['foreman-sign-1'] = {
      ...mine.signs['foreman-sign-1']!,
      removed: true,
    };

    const pub = toPublicMineView(mine);
    assert.equal('secretSeed' in pub, false);
    assert.equal(pub.relics.length, 1);
    assert.equal(pub.relics[0]?.finderName, 'Eve');
    assert.equal(pub.relics[0]?.name, 'Amber Copper Compass');
    assert.equal(pub.signs.some((s) => s.id === 'foreman-sign-1'), false);
  });
});
