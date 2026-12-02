import { SKY_DASH_PROMPTS, type SkyDashPrompt } from './skyDashCards.ts';
import type { GamePhase, PooledParticle } from './wordBlitzEngine.ts';

export const SKY_WORLD_WIDTH = 1280;
export const SKY_WORLD_HEIGHT = 720;
export const SKY_HUD_TOP_Y = 96;
export const SKY_MAX_DELTA_SEC = 0.05;
export const SKY_MAX_LIVES = 3;
export const SKY_MAX_PARTICLES = 140;
export const SKY_PROMPTS_PER_STAGE = 4;

export type SkyObstacleKind = 'barrier' | 'orbiter' | 'charger';

export interface SkyRunnerPlayer {
  x: number;
  y: number;
  vy: number;
  radius: number;
  onGround: boolean;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
  tiltAngle: number;
}

export interface SkyGatePair {
  id: number;
  x: number;
  width: number;
  topLabel: string;
  bottomLabel: string;
  correctLane: 'top' | 'bottom';
  resolved: boolean;
}

export interface SkyObstacle {
  id: number;
  kind: SkyObstacleKind;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  width: number;
  height: number;
  phase: number;
  telegraphTimer: number;
  surging: boolean;
  passed: boolean;
}

export interface SkyCrystal {
  id: number;
  x: number;
  y: number;
  radius: number;
  bobPhase: number;
  collected: boolean;
}

export interface SkyCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface SkyInputState {
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  diveHeld: boolean;
  dashJustPressed: boolean;
}

export interface SkyStepEvents {
  jumped: boolean;
  doubleJumped: boolean;
  dashed: boolean;
  crystalCollected: boolean;
  gateCorrect: boolean;
  gateWrong: boolean;
  playerDamaged: boolean;
  stageUp: boolean;
  gameOver: boolean;
}

export interface SkyDashState {
  phase: GamePhase;
  worldWidth: number;
  worldHeight: number;
  hudTopMargin: number;
  groundY: number;
  scrollSpeed: number;
  distance: number;
  score: number;
  bestScore: number;
  stage: number;
  gatesCleared: number;
  combo: number;
  maxCombo: number;
  lives: number;
  elapsedSec: number;
  hitstopTimer: number;
  trauma: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  nextEntityId: number;
  promptIndex: number;
  promptOrder: number[];
  currentPrompt: SkyDashPrompt;
  player: SkyRunnerPlayer;
  gates: SkyGatePair[];
  obstacles: SkyObstacle[];
  crystals: SkyCrystal[];
  particles: PooledParticle[];
  particleCursor: number;
  callouts: SkyCallout[];
  gateSpawnTimer: number;
  obstacleSpawnTimer: number;
  feedback: { correct: boolean; text: string; timer: number } | null;
  xpAwardedForRun: boolean;
  rngState: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function nextRng(state: SkyDashState): number {
  let s = (state.rngState >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  state.rngState = s;
  return s / 0x100000000;
}

function buildShuffledPromptOrder(seed: number): number[] {
  const indices = SKY_DASH_PROMPTS.map((_, i) => i);
  let s = (seed >>> 0) || 1;
  for (let i = indices.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = Math.floor((s / 0x100000000) * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  return indices;
}

function createEmptyParticles(): PooledParticle[] {
  const pool: PooledParticle[] = [];
  for (let i = 0; i < SKY_MAX_PARTICLES; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0,
      maxLife: 0.4,
      color: '#FBBF24',
    });
  }
  return pool;
}

function spawnParticles(
  state: SkyDashState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin = 60,
  speedMax = 220,
  sizeBase = 4
): void {
  for (let i = 0; i < count; i += 1) {
    const slot = state.particles[state.particleCursor];
    state.particleCursor = (state.particleCursor + 1) % SKY_MAX_PARTICLES;
    const angle = nextRng(state) * Math.PI * 2;
    const speed = speedMin + nextRng(state) * (speedMax - speedMin);
    const maxLife = 0.24 + nextRng(state) * 0.26;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed;
    slot.size = sizeBase + nextRng(state) * 3;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
  }
}

function addCallout(
  state: SkyDashState,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  state.callouts.push({
    id: state.nextEntityId++,
    text,
    x: clamp(x, 90, state.worldWidth - 90),
    y: clamp(y, state.hudTopMargin + 26, state.groundY - 24),
    vy: -52,
    life: 0.85,
    maxLife: 0.85,
    color,
  });
  if (state.callouts.length > 8) {
    state.callouts.shift();
  }
}

export function createSkyInput(): SkyInputState {
  return {
    jumpHeld: false,
    jumpJustPressed: false,
    diveHeld: false,
    dashJustPressed: false,
  };
}

export function computeSkyGroundY(worldHeight: number, bottomMargin: number): number {
  return Math.max(260, worldHeight - bottomMargin - 44);
}

export function getSkyGateGeometry(state: Pick<SkyDashState, 'hudTopMargin' | 'groundY'>): {
  playableSpan: number;
  topGateY: number;
  bottomGateY: number;
  laneSplitY: number;
} {
  const playableSpan = Math.max(220, state.groundY - state.hudTopMargin);
  const topGateY = state.groundY - Math.round(playableSpan * 0.36);
  const bottomGateY = state.groundY - Math.round(playableSpan * 0.11);
  const laneSplitY = (topGateY + bottomGateY) * 0.5;
  return { playableSpan, topGateY, bottomGateY, laneSplitY };
}

export function createSkyDashState(options?: {
  phase?: GamePhase;
  bestScore?: number;
  seed?: number;
  worldWidth?: number;
  worldHeight?: number;
  hudTopMargin?: number;
  bottomMargin?: number;
}): SkyDashState {
  const seed = options?.seed ?? 708901;
  const worldWidth = options?.worldWidth ?? SKY_WORLD_WIDTH;
  const worldHeight = options?.worldHeight ?? SKY_WORLD_HEIGHT;
  const hudTopMargin = options?.hudTopMargin ?? SKY_HUD_TOP_Y;
  const bottomMargin = options?.bottomMargin ?? 18;
  const groundY = computeSkyGroundY(worldHeight, bottomMargin);

  const promptOrder = buildShuffledPromptOrder(seed);
  const firstPrompt = SKY_DASH_PROMPTS[promptOrder[0]];
  const playerRadius = 20;

  const state: SkyDashState = {
    phase: options?.phase ?? 'title',
    worldWidth,
    worldHeight,
    hudTopMargin,
    groundY,
    scrollSpeed: 330,
    distance: 0,
    score: 0,
    bestScore: options?.bestScore ?? 0,
    stage: 1,
    gatesCleared: 0,
    combo: 0,
    maxCombo: 0,
    lives: SKY_MAX_LIVES,
    elapsedSec: 0,
    hitstopTimer: 0,
    trauma: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    nextEntityId: 1,
    promptIndex: 0,
    promptOrder,
    currentPrompt: firstPrompt,
    player: {
      x: Math.round(worldWidth * 0.2),
      y: groundY - playerRadius,
      vy: 0,
      radius: playerRadius,
      onGround: true,
      jumpsLeft: 2,
      coyoteTimer: 0.1,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      invulnTimer: options?.phase === 'playing' ? 1.1 : 0,
      hitFlashTimer: 0,
      squashX: 1,
      squashY: 1,
      tiltAngle: 0,
    },
    gates: [],
    obstacles: [],
    crystals: [],
    particles: createEmptyParticles(),
    particleCursor: 0,
    callouts: [],
    gateSpawnTimer: 0.35,
    obstacleSpawnTimer: 2.2,
    feedback: null,
    xpAwardedForRun: false,
    rngState: seed >>> 0 || 1,
  };

  // Seed opening obstacle + crystal arc so initial frame is visually alive
  const arcX = Math.round(worldWidth * 0.72);
  state.crystals.push(
    {
      id: state.nextEntityId++,
      x: arcX - 42,
      y: groundY - 96,
      radius: 13,
      bobPhase: 0,
      collected: false,
    },
    {
      id: state.nextEntityId++,
      x: arcX,
      y: groundY - 122,
      radius: 13,
      bobPhase: 0.8,
      collected: false,
    },
    {
      id: state.nextEntityId++,
      x: arcX + 42,
      y: groundY - 96,
      radius: 13,
      bobPhase: 1.6,
      collected: false,
    }
  );
  state.obstacles.push({
    id: state.nextEntityId++,
    kind: 'barrier',
    x: arcX,
    y: groundY - 26,
    baseY: groundY - 26,
    vx: 0,
    width: 34,
    height: 52,
    phase: 0,
    telegraphTimer: 0,
    surging: false,
    passed: false,
  });

  return state;
}

export function startNewSkyDashRun(
  prevBestScore: number,
  seed = Date.now(),
  bounds?: { worldWidth?: number; worldHeight?: number; hudTopMargin?: number; bottomMargin?: number }
): SkyDashState {
  return createSkyDashState({
    phase: 'playing',
    bestScore: prevBestScore,
    seed,
    ...bounds,
  });
}

export function computeSkyDashXpReward(score: number, gatesCleared: number): number {
  if (score <= 0 || gatesCleared <= 0) return 0;
  return clamp(Math.max(5, Math.floor(score / 45)), 5, 60);
}

function advancePrompt(state: SkyDashState): void {
  state.promptIndex += 1;
  if (state.promptIndex >= state.promptOrder.length) {
    state.promptIndex = 0;
    state.promptOrder = buildShuffledPromptOrder(state.rngState + 37);
  }
  state.currentPrompt = SKY_DASH_PROMPTS[state.promptOrder[state.promptIndex]];
}

export function spawnSkyGate(state: SkyDashState, forcedCorrectLane?: 'top' | 'bottom'): void {
  const correctOnTop =
    forcedCorrectLane !== undefined ? forcedCorrectLane === 'top' : nextRng(state) > 0.5;
  state.gates.push({
    id: state.nextEntityId++,
    x: state.worldWidth + 90,
    width: 112,
    topLabel: correctOnTop ? state.currentPrompt.correct : state.currentPrompt.wrong,
    bottomLabel: correctOnTop ? state.currentPrompt.wrong : state.currentPrompt.correct,
    correctLane: correctOnTop ? 'top' : 'bottom',
    resolved: false,
  });
}

export function spawnSkyObstacle(state: SkyDashState, forcedKind?: SkyObstacleKind): void {
  const roll = nextRng(state);
  const kind: SkyObstacleKind =
    forcedKind ?? (state.stage >= 2 && roll > 0.68 ? 'charger' : roll > 0.36 ? 'orbiter' : 'barrier');

  const geom = getSkyGateGeometry(state);
  if (kind === 'barrier') {
    const x = state.worldWidth + 60;
    state.obstacles.push({
      id: state.nextEntityId++,
      kind: 'barrier',
      x,
      y: state.groundY - 26,
      baseY: state.groundY - 26,
      vx: 0,
      width: 34,
      height: 52,
      phase: 0,
      telegraphTimer: 0,
      surging: false,
      passed: false,
    });
    // Helpful crystal arc encouraging clean jump
    if (nextRng(state) > 0.35) {
      state.crystals.push({
        id: state.nextEntityId++,
        x,
        y: geom.topGateY + 24,
        radius: 13,
        bobPhase: nextRng(state) * Math.PI * 2,
        collected: false,
      });
    }
  } else if (kind === 'orbiter') {
    const midY = geom.laneSplitY;
    state.obstacles.push({
      id: state.nextEntityId++,
      kind: 'orbiter',
      x: state.worldWidth + 60,
      y: midY,
      baseY: midY,
      vx: -40,
      width: 40,
      height: 36,
      phase: nextRng(state) * Math.PI * 2,
      telegraphTimer: 0,
      surging: false,
      passed: false,
    });
  } else {
    // High-speed crimson hawk with 0.55s horizontal laser telegraph along player's current band
    const laneY = clamp(
      state.player.y,
      state.hudTopMargin + 68,
      state.groundY - 34
    );
    state.obstacles.push({
      id: state.nextEntityId++,
      kind: 'charger',
      x: state.worldWidth - 28,
      y: laneY,
      baseY: laneY,
      vx: -(440 + state.stage * 45),
      width: 46,
      height: 28,
      phase: 0,
      telegraphTimer: 0.55,
      surging: false,
      passed: false,
    });
  }
}

function applySkyDamage(state: SkyDashState, events: SkyStepEvents): void {
  if (state.player.invulnTimer > 0 || state.player.dashTimer > 0 || state.phase !== 'playing') {
    return;
  }
  state.lives = Math.max(0, state.lives - 1);
  state.combo = 0;
  state.player.invulnTimer = 1.25;
  state.player.hitFlashTimer = 0.24;
  state.player.squashX = 1.3;
  state.player.squashY = 0.72;
  state.hitstopTimer = 0.05;
  state.trauma = Math.min(1, state.trauma + 0.65);
  spawnParticles(state, state.player.x, state.player.y, '#F43F5E', 18, 80, 260, 5);
  addCallout(state, 'Shield hit!', state.player.x + 28, state.player.y - 26, '#FB7185');
  events.playerDamaged = true;

  if (state.lives <= 0) {
    state.phase = 'gameover';
    state.bestScore = Math.max(state.bestScore, state.score);
    events.gameOver = true;
  }
}

export function stepSkyDash(
  state: SkyDashState,
  input: SkyInputState,
  rawDt: number
): SkyStepEvents {
  const events: SkyStepEvents = {
    jumped: false,
    doubleJumped: false,
    dashed: false,
    crystalCollected: false,
    gateCorrect: false,
    gateWrong: false,
    playerDamaged: false,
    stageUp: false,
    gameOver: false,
  };

  const dt = clamp(rawDt, 0, SKY_MAX_DELTA_SEC);
  if (dt <= 0) return events;

  state.trauma = Math.max(0, state.trauma - dt * 1.9);
  const shakeMag = state.trauma * state.trauma * 15;
  if (shakeMag > 0.05) {
    state.shakeOffsetX = (nextRng(state) * 2 - 1) * shakeMag;
    state.shakeOffsetY = (nextRng(state) * 2 - 1) * shakeMag;
  } else {
    state.shakeOffsetX = 0;
    state.shakeOffsetY = 0;
  }

  // Ambient glide on Title screen
  if (state.phase === 'title') {
    state.elapsedSec += dt;
    state.distance += 160 * dt;
    state.player.y = state.groundY - state.player.radius - Math.abs(Math.sin(state.elapsedSec * 3.2)) * 12;
    for (const cr of state.crystals) {
      cr.bobPhase += dt * 3;
    }
    return events;
  }

  if (state.phase !== 'playing') {
    return events;
  }

  for (let i = 0; i < SKY_MAX_PARTICLES; i += 1) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) {
      pt.active = false;
    } else {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
    }
  }

  for (let i = state.callouts.length - 1; i >= 0; i -= 1) {
    const c = state.callouts[i];
    c.life -= dt;
    c.y += c.vy * dt;
    if (c.life <= 0) {
      state.callouts.splice(i, 1);
    }
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  state.elapsedSec += dt;
  const p = state.player;
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.coyoteTimer = p.onGround ? 0.1 : Math.max(0, p.coyoteTimer - dt);
  p.jumpBufferTimer = input.jumpJustPressed ? 0.12 : Math.max(0, p.jumpBufferTimer - dt);
  p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
  p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

  // Phase Dash
  if (input.dashJustPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
    p.dashTimer = 0.22;
    p.dashCooldown = 1.05;
    p.vy = Math.min(p.vy, 0) * 0.2;
    p.squashX = 1.4;
    p.squashY = 0.72;
    spawnParticles(state, p.x, p.y, '#FBBF24', 12, 60, 180, 4);
    events.dashed = true;
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    spawnParticles(state, p.x - 16, p.y, '#FDE68A', 2, 10, 40, 3);
  }

  const effectiveSpeed = state.scrollSpeed * (p.dashTimer > 0 ? 1.55 : 1);
  state.distance += effectiveSpeed * dt;

  if (state.feedback) {
    state.feedback.timer -= dt;
    if (state.feedback.timer <= 0) {
      state.feedback = null;
    }
  }

  // Dynamic jump & gravity calibrated so even a single quick tap cleanly reaches & glides through topGateY on desktop & mobile
  const gateGeom = getSkyGateGeometry(state);
  const singleJumpHeight = gateGeom.playableSpan * 0.56;
  const peakTime = 0.48;
  const baseGravity = (2 * singleJumpHeight) / (peakTime * peakTime);
  const jumpVelocity = -(2 * singleJumpHeight) / peakTime;

  // Jump / Double-jump with coyote time & buffer
  if (p.jumpBufferTimer > 0) {
    if (p.onGround || p.coyoteTimer > 0) {
      p.jumpBufferTimer = 0;
      p.coyoteTimer = 0;
      p.onGround = false;
      p.jumpsLeft = 1;
      p.vy = jumpVelocity;
      p.squashX = 0.78;
      p.squashY = 1.28;
      spawnParticles(state, p.x, state.groundY - 4, '#38BDF8', 8, 50, 140, 3);
      events.jumped = true;
    } else if (p.jumpsLeft > 0) {
      p.jumpBufferTimer = 0;
      p.jumpsLeft = 0;
      p.vy = jumpVelocity * 0.85;
      p.squashX = 0.8;
      p.squashY = 1.24;
      spawnParticles(state, p.x, p.y + p.radius, '#FBBF24', 10, 50, 160, 3.5);
      events.doubleJumped = true;
    }
  }

  // Gravity + apex hang-time + fast-dive (never cut short tap height before reaching topGateY)
  if (p.dashTimer <= 0) {
    const gravity = input.diveHeld
      ? baseGravity * 2.1
      : !p.onGround && Math.abs(p.vy) < 165
      ? baseGravity * 0.55
      : !input.jumpHeld && p.vy < -120 && p.y < gateGeom.topGateY
      ? baseGravity * 1.25
      : baseGravity;
    p.vy += gravity * dt;
    if (input.diveHeld && !p.onGround && p.vy < baseGravity * 0.28) {
      p.vy = Math.max(p.vy, baseGravity * 0.25);
    }
  }

  p.y += p.vy * dt;
  const ceilingY = state.hudTopMargin + p.radius + 14;
  if (p.y < ceilingY) {
    p.y = ceilingY;
    p.vy = Math.max(0, p.vy);
  }

  const floorCenterY = state.groundY - p.radius;
  if (p.y >= floorCenterY) {
    if (!p.onGround && p.vy > 240) {
      p.squashX = 1.26;
      p.squashY = 0.76;
      spawnParticles(state, p.x, state.groundY - 2, '#94A3B8', 5, 30, 90, 2.5);
    }
    p.y = floorCenterY;
    p.vy = 0;
    p.onGround = true;
    p.jumpsLeft = 2;
  } else {
    p.onGround = false;
  }

  p.tiltAngle = clamp(p.vy / (Math.abs(jumpVelocity) * 2.2), -0.35, 0.35);

  const playableMidY = gateGeom.laneSplitY;

  // Update & resolve Dual Answer Gates
  for (let i = state.gates.length - 1; i >= 0; i -= 1) {
    const gate = state.gates[i];
    gate.x -= effectiveSpeed * dt;

    if (!gate.resolved && p.x >= gate.x - gate.width * 0.42 && p.x <= gate.x + gate.width * 0.42) {
      gate.resolved = true;
      const playerLane: 'top' | 'bottom' = p.y <= playableMidY + 8 ? 'top' : 'bottom';
      if (playerLane === gate.correctLane) {
        state.combo += 1;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.gatesCleared += 1;
        const mult = Math.min(4, 1 + Math.floor((state.combo - 1) / 2));
        const pts = 100 * mult;
        state.score += pts;
        state.bestScore = Math.max(state.bestScore, state.score);
        state.hitstopTimer = 0.032;
        state.trauma = Math.min(1, state.trauma + 0.22);
        state.feedback = {
          correct: true,
          text: `Nice! "${state.currentPrompt.correct}" completes: ${state.currentPrompt.prompt.replace(/_{3,}/, state.currentPrompt.correct)}`,
          timer: 2.3,
        };
        spawnParticles(state, p.x, p.y, '#58CC02', 20, 70, 250, 4.5);
        addCallout(
          state,
          `+${pts} "${state.currentPrompt.correct}"${mult > 1 ? ` x${mult}` : ''}`,
          p.x + 56,
          p.y - 28,
          '#58CC02'
        );
        events.gateCorrect = true;

        const nextStage = 1 + Math.floor(state.gatesCleared / SKY_PROMPTS_PER_STAGE);
        if (nextStage > state.stage) {
          state.stage = nextStage;
          state.scrollSpeed = Math.min(540, 330 + (state.stage - 1) * 32);
          state.score += 120;
          state.bestScore = Math.max(state.bestScore, state.score);
          addCallout(state, `Stage ${state.stage}! +120`, state.worldWidth / 2, state.hudTopMargin + 50, '#FBBF24');
          events.stageUp = true;
        }
      } else {
        events.gateWrong = true;
        state.feedback = {
          correct: false,
          text: `Correct word was "${state.currentPrompt.correct}" — ${state.currentPrompt.prompt.replace(/_{3,}/, `[${state.currentPrompt.correct}]`)}`,
          timer: 2.8,
        };
        addCallout(
          state,
          `Wanted "${state.currentPrompt.correct}"`,
          p.x + 64,
          p.y - 28,
          '#FB7185'
        );
        applySkyDamage(state, events);
      }

      if (!events.gameOver) {
        advancePrompt(state);
      }
    }

    if (gate.x < -140) {
      state.gates.splice(i, 1);
    }
  }

  // Update Crystals
  for (let i = state.crystals.length - 1; i >= 0; i -= 1) {
    const cr = state.crystals[i];
    cr.bobPhase += dt * 4;
    cr.x -= effectiveSpeed * dt;
    if (!cr.collected) {
      const dx = p.x - cr.x;
      const dy = p.y - cr.y;
      const rSum = p.radius + cr.radius + 4;
      if (dx * dx + dy * dy <= rSum * rSum) {
        cr.collected = true;
        state.score += 25;
        state.bestScore = Math.max(state.bestScore, state.score);
        spawnParticles(state, cr.x, cr.y, '#FBBF24', 8, 50, 150, 3);
        events.crystalCollected = true;
      }
    }
    if (cr.collected || cr.x < -50) {
      state.crystals.splice(i, 1);
    }
  }

  // Update Obstacles
  for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
    const ob = state.obstacles[i];
    ob.phase += dt * 3.4;

    if (ob.kind === 'charger') {
      if (!ob.surging) {
        ob.telegraphTimer -= dt;
        // Track slightly during first half of warning
        if (ob.telegraphTimer > 0.25) {
          ob.y += (clamp(p.y, state.hudTopMargin + 60, state.groundY - 30) - ob.y) * Math.min(1, dt * 5);
        }
        if (ob.telegraphTimer <= 0) {
          ob.surging = true;
        }
      } else {
        ob.x += (ob.vx - (p.dashTimer > 0 ? 180 : 0)) * dt;
      }
    } else if (ob.kind === 'orbiter') {
      ob.x -= (effectiveSpeed - ob.vx) * dt;
      ob.y = clamp(
        ob.baseY + Math.sin(ob.phase) * 58,
        state.hudTopMargin + 48,
        state.groundY - 40
      );
    } else {
      ob.x -= effectiveSpeed * dt;
    }

    // Score tiny dodge bonus when passing behind player
    if (!ob.passed && ob.x + ob.width / 2 < p.x - p.radius) {
      ob.passed = true;
      state.score += 10;
      state.bestScore = Math.max(state.bestScore, state.score);
    }

    // AABB vs Player Circle collision (skip chargers while telegraphing on right edge)
    if (ob.kind !== 'charger' || ob.surging) {
      const halfW = ob.width * 0.45;
      const halfH = ob.height * 0.45;
      const nearestX = clamp(p.x, ob.x - halfW, ob.x + halfW);
      const nearestY = clamp(p.y, ob.y - halfH, ob.y + halfH);
      const dx = p.x - nearestX;
      const dy = p.y - nearestY;
      if (dx * dx + dy * dy <= (p.radius - 3) * (p.radius - 3)) {
        applySkyDamage(state, events);
        if (events.gameOver) break;
      }
    }

    if (ob.x < -100) {
      state.obstacles.splice(i, 1);
    }
  }

  // Spawn Answer Gates & Obstacles cleanly without overlapping right on top of a gate
  if (!events.gameOver) {
    state.gateSpawnTimer -= dt;
    state.obstacleSpawnTimer -= dt;

    if (state.gateSpawnTimer <= 0) {
      state.gateSpawnTimer = Math.max(2.6, 3.6 - (state.stage - 1) * 0.2);
      // Push back next obstacle briefly so gate approach is fair and legible
      state.obstacleSpawnTimer = Math.max(state.obstacleSpawnTimer, 1.15);
      spawnSkyGate(state);
    } else if (state.obstacleSpawnTimer <= 0) {
      const gateTooClose = state.gates.some((g) => Math.abs(g.x - state.worldWidth) < 260);
      if (!gateTooClose) {
        state.obstacleSpawnTimer = Math.max(0.95, 1.8 - (state.stage - 1) * 0.14);
        spawnSkyObstacle(state);
      } else {
        state.obstacleSpawnTimer = 0.35;
      }
    }
  }

  return events;
}
