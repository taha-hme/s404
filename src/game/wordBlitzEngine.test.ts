import assert from 'node:assert/strict';
import test from 'node:test';
import { WORD_BLITZ_CARDS } from './wordBlitzCards.ts';
import {
  computeLeagueXpReward,
  createEmptyInput,
  createWordBlitzState,
  MAX_LIVES,
  MAX_PARTICLES,
  spawnWaveEnemies,
  startNewRun,
  stepWordBlitz,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './wordBlitzEngine.ts';

test('deck covers Units 7, 8, and 9 with distinct target words and 3 distractors each', () => {
  const units = new Set(WORD_BLITZ_CARDS.map((c) => c.unitId));
  assert.deepEqual([...units].sort(), ['unit-7', 'unit-8', 'unit-9']);
  for (const card of WORD_BLITZ_CARDS) {
    assert.ok(card.clue.length > 10);
    assert.ok(card.target.length >= 2);
    assert.equal(card.distractors.length, 3);
    assert.ok(!card.distractors.includes(card.target));
  }
});

test('stepWordBlitz clamps large delta spikes cleanly and updates ambient title without damaging player', () => {
  const state = createWordBlitzState({ phase: 'title', seed: 123 });
  const input = createEmptyInput();
  const startTargetX = state.target.x;

  // Simulate huge tab-switch spike of 5 seconds -> clamped to MAX_DELTA_SEC (0.05s)
  stepWordBlitz(state, input, 5.0);

  assert.equal(state.phase, 'title');
  assert.equal(state.lives, MAX_LIVES);
  assert.equal(state.score, 0);
  assert.ok(Math.abs(state.target.x - startTargetX) < 10);
  assert.equal(state.particles.length, MAX_PARTICLES);
});

test('player movement, dash cooldown, and buffered firing behave deterministically', () => {
  const state = startNewRun(0, 777);
  const input = createEmptyInput();
  input.right = true;
  input.firePressed = true;

  const initialX = state.player.x;
  const events = stepWordBlitz(state, input, 0.016);

  assert.equal(events.fired, true);
  assert.equal(state.bolts.length, 1);
  assert.ok(state.player.x > initialX);

  // Dash gives immediate burst speed & sets cooldown
  input.firePressed = false;
  input.dashPressed = true;
  const dashEvents = stepWordBlitz(state, input, 0.016);
  assert.equal(dashEvents.dashed, true);
  assert.ok(state.player.dashTimer > 0);
  assert.ok(state.player.dashCooldown > 0.5);
});

test('capturing target words increments score, combo, advances card, and escalates wave every 4 clues', () => {
  const state = startNewRun(0, 99);
  const input = createEmptyInput();

  for (let i = 0; i < 4; i += 1) {
    const prevWord = state.target.word;
    state.player.x = state.target.x;
    state.player.y = state.target.y;
    const ev = stepWordBlitz(state, input, 0.016);
    assert.equal(ev.wordCaptured, true);
    assert.notEqual(state.target.word, prevWord);
    // Clear hitstop after capture so subsequent simulation ticks run immediately
    state.hitstopTimer = 0;
  }

  assert.equal(state.wordsSolved, 4);
  assert.equal(state.wave, 2);
  assert.ok(state.score > 400);
  assert.ok(state.bestScore >= state.score);
  assert.ok(state.enemies.some((e) => e.kind === 'charger'));
});

test('charger enemy transitions from approach -> telegraph -> surge -> recover', () => {
  const state = startNewRun(0, 555);
  state.enemies = [];
  spawnWaveEnemies(state, 1, 'charger');
  const charger = state.enemies[0];
  assert.equal(charger.kind, 'charger');
  assert.equal(charger.chargerStage, 'approach');

  // Position charger close enough to trigger telegraph
  charger.x = state.player.x + 180;
  charger.y = state.player.y;
  const input = createEmptyInput();
  stepWordBlitz(state, input, 0.016);
  assert.equal(charger.chargerStage, 'telegraph');

  // Advance past 0.55s telegraph in clamped steps
  for (let i = 0; i < 15; i += 1) {
    stepWordBlitz(state, input, 0.045);
  }
  assert.ok(charger.chargerStage === 'surge' || charger.chargerStage === 'recover');
});

test('enemy collision reduces lives, resets combo, and transitions to gameover at 0 lives', () => {
  const state = startNewRun(0, 888);
  assert.ok(state.player.invulnTimer > 0);
  state.player.invulnTimer = 0;
  state.combo = 3;
  state.lives = 1;
  state.enemies = [
    {
      id: 900,
      kind: 'chaser',
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 20,
      hp: 2,
      maxHp: 2,
      phase: 0,
      hitFlashTimer: 0,
      dyingTimer: 0,
    },
  ];
  const input = createEmptyInput();
  const ev = stepWordBlitz(state, input, 0.016);

  assert.equal(ev.playerDamaged, true);
  assert.equal(ev.gameOver, true);
  assert.equal(state.lives, 0);
  assert.equal(state.combo, 0);
  assert.equal(state.phase, 'gameover');
});

test('bolt hits destroy enemies with KO timer and keep entities bounded inside world', () => {
  const state = startNewRun(0, 222);
  state.enemies = [
    {
      id: 901,
      kind: 'decoy',
      x: state.player.x + 80,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 26,
      hp: 1,
      maxHp: 1,
      label: 'hoax',
      phase: 0,
      hitFlashTimer: 0,
      dyingTimer: 0,
    },
  ];
  state.bolts.push({
    id: 902,
    x: state.player.x + 75,
    y: state.player.y,
    vx: 600,
    vy: 0,
    radius: 7,
    life: 1,
  });

  const ev = stepWordBlitz(state, createEmptyInput(), 0.016);
  assert.equal(ev.enemyHit, true);
  assert.equal(ev.enemyDestroyed, true);
  assert.ok(state.enemies[0].dyingTimer > 0);
  assert.ok(state.player.x >= 0 && state.player.x <= WORLD_WIDTH);
  assert.ok(state.player.y >= 0 && state.player.y <= WORLD_HEIGHT);
});

test('computeLeagueXpReward scales sensibly and stays capped at 60 XP', () => {
  assert.equal(computeLeagueXpReward(0, 0), 0);
  assert.equal(computeLeagueXpReward(100, 1), 5);
  assert.equal(computeLeagueXpReward(900, 5), 20);
  assert.equal(computeLeagueXpReward(9000, 25), 60);
});
