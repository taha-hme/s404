import assert from 'node:assert/strict';
import test from 'node:test';
import { SKY_DASH_PROMPTS } from './skyDashCards.ts';
import {
  computeSkyDashXpReward,
  createSkyDashState,
  createSkyInput,
  getSkyGateGeometry,
  SKY_MAX_LIVES,
  SKY_MAX_PARTICLES,
  spawnSkyGate,
  spawnSkyObstacle,
  startNewSkyDashRun,
  stepSkyDash,
} from './skyDashEngine.ts';

test('sky dash prompts cover Units 7, 8, and 9 with distinct correct and wrong answers', () => {
  const units = new Set(SKY_DASH_PROMPTS.map((p) => p.unitId));
  assert.deepEqual([...units].sort(), ['unit-7', 'unit-8', 'unit-9']);
  for (const item of SKY_DASH_PROMPTS) {
    assert.ok(item.prompt.includes('___'));
    assert.ok(item.correct.length >= 1);
    assert.ok(item.wrong.length >= 1);
    assert.notEqual(item.correct.toLowerCase(), item.wrong.toLowerCase());
  }
});

test('title screen ambient step clamps delta spikes and keeps player safe', () => {
  const state = createSkyDashState({ phase: 'title', seed: 101 });
  const input = createSkyInput();

  stepSkyDash(state, input, 4.0);
  assert.equal(state.phase, 'title');
  assert.equal(state.lives, SKY_MAX_LIVES);
  assert.equal(state.score, 0);
  assert.equal(state.particles.length, SKY_MAX_PARTICLES);
});

test('player jump, double-jump, dive, and phase-dash physics work cleanly', () => {
  const state = startNewSkyDashRun(0, 202);
  const input = createSkyInput();

  // First jump from ground
  input.jumpJustPressed = true;
  input.jumpHeld = true;
  const ev1 = stepSkyDash(state, input, 0.016);
  assert.equal(ev1.jumped, true);
  assert.equal(state.player.onGround, false);
  assert.equal(state.player.jumpsLeft, 1);

  // Double jump mid-air
  input.jumpJustPressed = true;
  const ev2 = stepSkyDash(state, input, 0.016);
  assert.equal(ev2.doubleJumped, true);
  assert.equal(state.player.jumpsLeft, 0);

  // Dash gives invulnerable surge & cooldown
  input.jumpJustPressed = false;
  input.dashJustPressed = true;
  const ev3 = stepSkyDash(state, input, 0.016);
  assert.equal(ev3.dashed, true);
  assert.ok(state.player.dashTimer > 0);
  assert.ok(state.player.dashCooldown > 0.5);
});

test('passing through correct vs wrong answer gate updates score, combo, stage, or damage', () => {
  const state = startNewSkyDashRun(0, 303);
  state.player.invulnTimer = 0;
  state.obstacles = [];

  for (let i = 0; i < 4; i += 1) {
    state.gates = [];
    spawnSkyGate(state, 'top');
    state.gates[0].x = state.player.x;
    state.player.y = state.hudTopMargin + 90; // top lane
    const ev = stepSkyDash(state, createSkyInput(), 0.016);
    assert.equal(ev.gateCorrect, true);
    state.hitstopTimer = 0;
  }

  assert.equal(state.gatesCleared, 4);
  assert.equal(state.stage, 2);
  assert.ok(state.score > 400);

  // Wrong lane damages player and resets combo
  state.gates = [];
  spawnSkyGate(state, 'top');
  state.gates[0].x = state.player.x;
  state.player.y = state.groundY - state.player.radius; // bottom lane
  const evWrong = stepSkyDash(state, createSkyInput(), 0.016);
  assert.equal(evWrong.gateWrong, true);
  assert.equal(evWrong.playerDamaged, true);
  assert.equal(state.combo, 0);
  assert.equal(state.lives, SKY_MAX_LIVES - 1);
});

test('charger obstacle telegraphs for 0.55s before surging and barrier collision can end run', () => {
  const state = startNewSkyDashRun(0, 404);
  state.obstacles = [];
  spawnSkyObstacle(state, 'charger');
  const charger = state.obstacles[0];
  assert.equal(charger.kind, 'charger');
  assert.equal(charger.surging, false);

  for (let i = 0; i < 15; i += 1) {
    stepSkyDash(state, createSkyInput(), 0.045);
  }
  assert.equal(charger.surging, true);

  // Fatal collision transitions to gameover cleanly
  state.player.invulnTimer = 0;
  state.lives = 1;
  state.obstacles = [
    {
      id: 999,
      kind: 'barrier',
      x: state.player.x,
      y: state.player.y,
      baseY: state.player.y,
      vx: 0,
      width: 34,
      height: 52,
      phase: 0,
      telegraphTimer: 0,
      surging: false,
      passed: false,
    },
  ];
  const ev = stepSkyDash(state, createSkyInput(), 0.016);
  assert.equal(ev.playerDamaged, true);
  assert.equal(ev.gameOver, true);
  assert.equal(state.phase, 'gameover');
});

test('computeSkyDashXpReward caps cleanly at 60 XP', () => {
  assert.equal(computeSkyDashXpReward(0, 0), 0);
  assert.equal(computeSkyDashXpReward(120, 1), 5);
  assert.equal(computeSkyDashXpReward(900, 5), 20);
  assert.equal(computeSkyDashXpReward(9000, 30), 60);
});

test('single jump reliably reaches the upper answer gate on both desktop and mobile portrait', () => {
  const configs = [
    { worldWidth: 1280, worldHeight: 720, hudTopMargin: 136, bottomMargin: 18 },
    { worldWidth: 560, worldHeight: 1212, hudTopMargin: 210, bottomMargin: 195 },
  ];

  for (const cfg of configs) {
    const state = startNewSkyDashRun(0, 505, cfg);
    state.obstacles = [];
    const geom = getSkyGateGeometry(state);
    let minPlayerY = state.player.y;

    const input = createSkyInput();
    input.jumpJustPressed = true;
    input.jumpHeld = true;
    stepSkyDash(state, input, 0.016);
    minPlayerY = Math.min(minPlayerY, state.player.y);

    input.jumpJustPressed = false;
    for (let i = 0; i < 30; i += 1) {
      stepSkyDash(state, input, 0.016);
      minPlayerY = Math.min(minPlayerY, state.player.y);
    }

    assert.ok(
      minPlayerY <= geom.topGateY + 8,
      `Expected minPlayerY (${minPlayerY}) <= topGateY (${geom.topGateY})`
    );
  }
});

test('even a brief 1-frame quick tap reaches comfortably above topGateY on desktop and mobile', () => {
  const configs = [
    { worldWidth: 1280, worldHeight: 720, hudTopMargin: 168, bottomMargin: 18 },
    { worldWidth: 560, worldHeight: 1212, hudTopMargin: 270, bottomMargin: 132 },
  ];

  for (const cfg of configs) {
    const state = startNewSkyDashRun(0, 606, cfg);
    state.obstacles = [];
    const geom = getSkyGateGeometry(state);
    let minPlayerY = state.player.y;

    const tapInput = createSkyInput();
    tapInput.jumpJustPressed = true;
    tapInput.jumpHeld = true;
    stepSkyDash(state, tapInput, 0.016);
    minPlayerY = Math.min(minPlayerY, state.player.y);

    // Release immediately after frame 1 (like a fast tap/click)
    const releaseInput = createSkyInput();
    for (let i = 0; i < 36; i += 1) {
      stepSkyDash(state, releaseInput, 0.016);
      minPlayerY = Math.min(minPlayerY, state.player.y);
    }

    assert.ok(
      minPlayerY <= geom.topGateY,
      `Quick tap minPlayerY (${minPlayerY}) must reach <= topGateY (${geom.topGateY})`
    );
  }
});
