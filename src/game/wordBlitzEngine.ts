import { WORD_BLITZ_CARDS, type WordBlitzCard } from './wordBlitzCards.ts';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const HUD_TOP_SAFE_Y = 96;
export const MAX_DELTA_SEC = 0.05;
export const MAX_LIVES = 3;
export const WORDS_PER_WAVE = 4;
export const MAX_PARTICLES = 160;
export const MAX_BOLTS = 24;
export const MAX_ENEMIES = 16;

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type EnemyKind = 'decoy' | 'chaser' | 'charger';
export type ChargerStage = 'approach' | 'telegraph' | 'surge' | 'recover';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  fireCooldown: number;
  fireBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
}

export interface TargetOrbState {
  id: number;
  word: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bobPhase: number;
  squash: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  label?: string;
  phase: number;
  hitFlashTimer: number;
  dyingTimer: number;
  chargerStage?: ChargerStage;
  chargerTimer?: number;
  aimX?: number;
  aimY?: number;
}

export interface BoltEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
}

export interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface GameInputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  firePressed: boolean;
  dashPressed: boolean;
  pointerActive: boolean;
  pointerX: number;
  pointerY: number;
}

export interface StepEvents {
  fired: boolean;
  dashed: boolean;
  wordCaptured: boolean;
  enemyHit: boolean;
  enemyDestroyed: boolean;
  playerDamaged: boolean;
  waveCleared: boolean;
  gameOver: boolean;
}

export interface WordBlitzState {
  phase: GamePhase;
  worldWidth: number;
  worldHeight: number;
  hudTopMargin: number;
  bottomMargin: number;
  score: number;
  bestScore: number;
  wave: number;
  wordsSolved: number;
  combo: number;
  maxCombo: number;
  lives: number;
  elapsedSec: number;
  hitstopTimer: number;
  trauma: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  nextEntityId: number;
  cardIndex: number;
  cardOrder: number[];
  currentCard: WordBlitzCard;
  player: PlayerState;
  target: TargetOrbState;
  enemies: EnemyEntity[];
  bolts: BoltEntity[];
  particles: PooledParticle[];
  particleCursor: number;
  callouts: FloatingCallout[];
  spawnTimer: number;
  feedback: { correct: boolean; text: string; timer: number } | null;
  xpAwardedForRun: boolean;
  rngState: number;
}

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function nextRng(state: WordBlitzState): number {
  let s = (state.rngState >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  state.rngState = s;
  return s / 0x100000000;
}

function buildShuffledCardOrder(seed: number): number[] {
  const indices = WORD_BLITZ_CARDS.map((_, i) => i);
  const rand = createSeededRng(seed);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  return indices;
}

function createEmptyParticles(): PooledParticle[] {
  const pool: PooledParticle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0,
      maxLife: 0.4,
      color: '#38BDF8',
    });
  }
  return pool;
}

export function spawnParticles(
  state: WordBlitzState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin = 70,
  speedMax = 240,
  sizeBase = 4
): void {
  for (let i = 0; i < count; i += 1) {
    const slot = state.particles[state.particleCursor];
    state.particleCursor = (state.particleCursor + 1) % MAX_PARTICLES;
    const angle = nextRng(state) * Math.PI * 2;
    const speed = speedMin + nextRng(state) * (speedMax - speedMin);
    const maxLife = 0.25 + nextRng(state) * 0.28;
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
  state: WordBlitzState,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  const id = state.nextEntityId++;
  state.callouts.push({
    id,
    text,
    x: clamp(x, 80, state.worldWidth - 80),
    y: clamp(y, state.hudTopMargin + 24, state.worldHeight - state.bottomMargin - 20),
    vy: -48,
    life: 0.85,
    maxLife: 0.85,
    color,
  });
  if (state.callouts.length > 10) {
    state.callouts.shift();
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function spawnTargetFarFromPlayer(state: WordBlitzState, word: string): TargetOrbState {
  const minY = state.hudTopMargin + 48;
  const maxY = Math.max(minY + 120, state.worldHeight - state.bottomMargin - 48);
  const minX = 96;
  const maxX = Math.max(minX + 140, state.worldWidth - 96);
  let x = (minX + maxX) * 0.65;
  let y = (minY + maxY) * 0.5;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candX = minX + nextRng(state) * (maxX - minX);
    const candY = minY + nextRng(state) * (maxY - minY);
    const dx = candX - state.player.x;
    const dy = candY - state.player.y;
    if (dx * dx + dy * dy >= 200 * 200) {
      x = candX;
      y = candY;
      break;
    }
  }
  const angle = nextRng(state) * Math.PI * 2;
  const speed = 42 + state.wave * 5;
  return {
    id: state.nextEntityId++,
    word,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 30,
    bobPhase: nextRng(state) * Math.PI * 2,
    squash: 1,
  };
}

function spawnEnemyEdgePosition(state: WordBlitzState): { x: number; y: number } {
  const minY = state.hudTopMargin + 36;
  const maxY = Math.max(minY + 100, state.worldHeight - state.bottomMargin - 36);
  const side = Math.floor(nextRng(state) * 4);
  if (side === 0) {
    return { x: 48, y: minY + nextRng(state) * (maxY - minY) };
  }
  if (side === 1) {
    return {
      x: state.worldWidth - 48,
      y: minY + nextRng(state) * (maxY - minY),
    };
  }
  if (side === 2) {
    return { x: 72 + nextRng(state) * (state.worldWidth - 144), y: minY };
  }
  return { x: 72 + nextRng(state) * (state.worldWidth - 144), y: maxY };
}

export function spawnWaveEnemies(
  state: WordBlitzState,
  count: number,
  forcedKind?: EnemyKind
): void {
  const distractors = state.currentCard.distractors;
  for (let i = 0; i < count; i += 1) {
    if (state.enemies.length >= MAX_ENEMIES) break;

    let kind: EnemyKind = forcedKind ?? 'decoy';
    if (!forcedKind) {
      const roll = nextRng(state);
      if (state.wave >= 2 && roll > 0.72) {
        kind = 'charger';
      } else if (roll > 0.42) {
        kind = 'chaser';
      } else {
        kind = 'decoy';
      }
    }

    let pos = spawnEnemyEdgePosition(state);
    // Keep generous safe spawn margin from player
    const pdx = pos.x - state.player.x;
    const pdy = pos.y - state.player.y;
    const minDist = Math.min(340, state.worldWidth * 0.45);
    if (pdx * pdx + pdy * pdy < minDist * minDist) {
      pos = {
        x: state.player.x < state.worldWidth / 2 ? state.worldWidth - 64 : 64,
        y:
          state.player.y < state.worldHeight / 2
            ? state.worldHeight - state.bottomMargin - 56
            : state.hudTopMargin + 56,
      };
    }

    const toCenterAngle = Math.atan2(state.worldHeight / 2 - pos.y, state.worldWidth / 2 - pos.x);
    if (kind === 'decoy') {
      const label = distractors[(state.enemies.length + i) % distractors.length];
      const speed = 78 + state.wave * 8;
      state.enemies.push({
        id: state.nextEntityId++,
        kind: 'decoy',
        x: pos.x,
        y: pos.y,
        vx: Math.cos(toCenterAngle) * speed,
        vy: Math.sin(toCenterAngle) * speed,
        radius: 26,
        hp: 1,
        maxHp: 1,
        label,
        phase: nextRng(state) * Math.PI * 2,
        hitFlashTimer: 0,
        dyingTimer: 0,
      });
    } else if (kind === 'chaser') {
      const speed = 78 + state.wave * 10;
      state.enemies.push({
        id: state.nextEntityId++,
        kind: 'chaser',
        x: pos.x,
        y: pos.y,
        vx: Math.cos(toCenterAngle) * speed,
        vy: Math.sin(toCenterAngle) * speed,
        radius: 20,
        hp: 2,
        maxHp: 2,
        phase: nextRng(state) * Math.PI * 2,
        hitFlashTimer: 0,
        dyingTimer: 0,
      });
    } else {
      state.enemies.push({
        id: state.nextEntityId++,
        kind: 'charger',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 23,
        hp: 3,
        maxHp: 3,
        phase: nextRng(state) * Math.PI * 2,
        hitFlashTimer: 0,
        dyingTimer: 0,
        chargerStage: 'approach',
        chargerTimer: 1.05,
        aimX: state.player.x,
        aimY: state.player.y,
      });
    }
  }
}

export function createWordBlitzState(options?: {
  phase?: GamePhase;
  bestScore?: number;
  seed?: number;
  worldWidth?: number;
  worldHeight?: number;
  hudTopMargin?: number;
  bottomMargin?: number;
}): WordBlitzState {
  const seed = options?.seed ?? 404789;
  const worldWidth = options?.worldWidth ?? WORLD_WIDTH;
  const worldHeight = options?.worldHeight ?? WORLD_HEIGHT;
  const hudTopMargin = options?.hudTopMargin ?? HUD_TOP_SAFE_Y;
  const bottomMargin = options?.bottomMargin ?? 16;
  const playableMidY = hudTopMargin + (worldHeight - hudTopMargin - bottomMargin) * 0.5;
  const cardOrder = buildShuffledCardOrder(seed);
  const firstCard = WORD_BLITZ_CARDS[cardOrder[0]];
  const initialState: WordBlitzState = {
    phase: options?.phase ?? 'title',
    worldWidth,
    worldHeight,
    hudTopMargin,
    bottomMargin,
    score: 0,
    bestScore: options?.bestScore ?? 0,
    wave: 1,
    wordsSolved: 0,
    combo: 0,
    maxCombo: 0,
    lives: MAX_LIVES,
    elapsedSec: 0,
    hitstopTimer: 0,
    trauma: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    nextEntityId: 1,
    cardIndex: 0,
    cardOrder,
    currentCard: firstCard,
    player: {
      x: worldWidth * 0.28,
      y: playableMidY,
      vx: 0,
      vy: 0,
      radius: 19,
      aimAngle: 0,
      fireCooldown: 0,
      fireBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: options?.phase === 'playing' ? 1.2 : 0,
      hitFlashTimer: 0,
      squashX: 1,
      squashY: 1,
    },
    target: {
      id: 99,
      word: firstCard.target,
      x: worldWidth * 0.72,
      y: playableMidY,
      vx: 45,
      vy: -32,
      radius: 30,
      bobPhase: 0,
      squash: 1,
    },
    enemies: [],
    bolts: [],
    particles: createEmptyParticles(),
    particleCursor: 0,
    callouts: [],
    spawnTimer: 2.2,
    feedback: null,
    xpAwardedForRun: false,
    rngState: seed >>> 0 || 1,
  };

  // Seed opening mix of all 3 enemy behaviors so action is immediately varied and legible
  spawnWaveEnemies(initialState, 1, 'decoy');
  spawnWaveEnemies(initialState, 1, 'chaser');
  spawnWaveEnemies(initialState, 1, 'decoy');
  return initialState;
}

export function startNewRun(
  prevBestScore: number,
  seed = Date.now(),
  bounds?: { worldWidth?: number; worldHeight?: number; hudTopMargin?: number; bottomMargin?: number }
): WordBlitzState {
  return createWordBlitzState({
    phase: 'playing',
    bestScore: prevBestScore,
    seed,
    ...bounds,
  });
}

export function computeLeagueXpReward(score: number, wordsSolved: number): number {
  if (score <= 0 || wordsSolved <= 0) return 0;
  return clamp(Math.max(5, Math.floor(score / 45)), 5, 60);
}

export function createEmptyInput(): GameInputState {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    firePressed: false,
    dashPressed: false,
    pointerActive: false,
    pointerX: WORLD_WIDTH * 0.6,
    pointerY: WORLD_HEIGHT * 0.5,
  };
}

function advanceCardAndRefreshDecoys(state: WordBlitzState): void {
  state.cardIndex += 1;
  if (state.cardIndex >= state.cardOrder.length) {
    state.cardIndex = 0;
    state.cardOrder = buildShuffledCardOrder(state.rngState + 71);
  }
  state.currentCard = WORD_BLITZ_CARDS[state.cardOrder[state.cardIndex]];
  state.target = spawnTargetFarFromPlayer(state, state.currentCard.target);

  // Refresh decoy labels to reflect the new card's distractors
  let decoyIdx = 0;
  for (const enemy of state.enemies) {
    if (enemy.kind === 'decoy' && enemy.dyingTimer <= 0) {
      enemy.label = state.currentCard.distractors[decoyIdx % state.currentCard.distractors.length];
      decoyIdx += 1;
    }
  }
}

function applyDamageToPlayer(state: WordBlitzState, events: StepEvents): void {
  if (state.player.invulnTimer > 0 || state.player.dashTimer > 0 || state.phase !== 'playing') {
    return;
  }
  state.lives = Math.max(0, state.lives - 1);
  state.combo = 0;
  state.player.invulnTimer = 1.25;
  state.player.hitFlashTimer = 0.24;
  state.player.squashX = 1.32;
  state.player.squashY = 0.72;
  state.hitstopTimer = 0.055;
  state.trauma = Math.min(1, state.trauma + 0.65);
  spawnParticles(state, state.player.x, state.player.y, '#F43F5E', 18, 90, 290, 5);
  addCallout(state, 'Shield hit!', state.player.x, state.player.y - 24, '#FB7185');
  events.playerDamaged = true;

  if (state.lives <= 0) {
    state.phase = 'gameover';
    state.bestScore = Math.max(state.bestScore, state.score);
    events.gameOver = true;
  }
}

function captureTargetWord(state: WordBlitzState, events: StepEvents): void {
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.wordsSolved += 1;
  const multiplier = Math.min(4, 1 + Math.floor((state.combo - 1) / 2));
  const points = 100 * multiplier;
  state.score += points;
  state.bestScore = Math.max(state.bestScore, state.score);
  state.hitstopTimer = 0.036;
  state.trauma = Math.min(1, state.trauma + 0.25);
  state.feedback = {
    correct: true,
    text: `Matched "${state.target.word}" — ${state.currentCard.clue}`,
    timer: 2.4,
  };

  spawnParticles(state, state.target.x, state.target.y, '#58CC02', 20, 80, 280, 5);
  addCallout(
    state,
    `+${points} "${state.target.word}"${multiplier > 1 ? ` x${multiplier}` : ''}`,
    state.target.x,
    state.target.y - 24,
    '#58CC02'
  );
  events.wordCaptured = true;

  const expectedWave = 1 + Math.floor(state.wordsSolved / WORDS_PER_WAVE);
  if (expectedWave > state.wave) {
    state.wave = expectedWave;
    state.score += 120;
    state.bestScore = Math.max(state.bestScore, state.score);
    addCallout(
      state,
      `Wave ${state.wave}! +120`,
      state.worldWidth / 2,
      state.hudTopMargin + 52,
      '#FBBF24'
    );
    events.waveCleared = true;
    // Escalate wave density cleanly
    spawnWaveEnemies(state, 1, 'charger');
    spawnWaveEnemies(state, 1, 'chaser');
  } else if (state.enemies.length < 4 + state.wave) {
    spawnWaveEnemies(state, 1);
  }

  advanceCardAndRefreshDecoys(state);
}

export function stepWordBlitz(
  state: WordBlitzState,
  input: GameInputState,
  rawDt: number
): StepEvents {
  const events: StepEvents = {
    fired: false,
    dashed: false,
    wordCaptured: false,
    enemyHit: false,
    enemyDestroyed: false,
    playerDamaged: false,
    waveCleared: false,
    gameOver: false,
  };

  const dt = clamp(rawDt, 0, MAX_DELTA_SEC);
  if (dt <= 0) return events;

  // Screen shake decays smoothly across all live states
  state.trauma = Math.max(0, state.trauma - dt * 1.9);
  const shakeMag = state.trauma * state.trauma * 16;
  if (shakeMag > 0.05) {
    state.shakeOffsetX = (nextRng(state) * 2 - 1) * shakeMag;
    state.shakeOffsetY = (nextRng(state) * 2 - 1) * shakeMag;
  } else {
    state.shakeOffsetX = 0;
    state.shakeOffsetY = 0;
  }

  const minPlayY = state.hudTopMargin + 36;
  const maxPlayY = Math.max(minPlayY + 120, state.worldHeight - state.bottomMargin - 36);

  // Ambient live drift on Title screen without mutating score/lives
  if (state.phase === 'title') {
    state.elapsedSec += dt;
    state.target.bobPhase += dt * 2.2;
    state.target.x += state.target.vx * dt * 0.45;
    state.target.y += state.target.vy * dt * 0.45;
    if (state.target.x < 96 || state.target.x > state.worldWidth - 96) state.target.vx *= -1;
    if (state.target.y < minPlayY + 20 || state.target.y > maxPlayY - 20) {
      state.target.vy *= -1;
    }
    for (const enemy of state.enemies) {
      enemy.phase += dt * 1.8;
      enemy.x += enemy.vx * dt * 0.35;
      enemy.y += enemy.vy * dt * 0.35;
      if (enemy.x < 56 || enemy.x > state.worldWidth - 56) enemy.vx *= -1;
      if (enemy.y < minPlayY || enemy.y > maxPlayY) enemy.vy *= -1;
    }
    return events;
  }

  if (state.phase !== 'playing') {
    return events;
  }

  // Particles & callouts keep animating smoothly even during brief hitstop
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    const p = state.particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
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

  if (state.feedback) {
    state.feedback.timer -= dt;
    if (state.feedback.timer <= 0) {
      state.feedback = null;
    }
  }

  // Player timers & squash recovery
  const player = state.player;
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  player.fireBufferTimer = Math.max(0, player.fireBufferTimer - dt);
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
  player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

  if (input.firePressed) {
    player.fireBufferTimer = 0.12;
  }

  // Movement vector
  let moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const moveLen = Math.hypot(moveX, moveY);
  if (moveLen > 0) {
    moveX /= moveLen;
    moveY /= moveLen;
  }

  // Aim angle tracks pointer if active, else movement direction
  if (input.pointerActive) {
    player.aimAngle = Math.atan2(input.pointerY - player.y, input.pointerX - player.x);
  } else if (moveLen > 0) {
    player.aimAngle = Math.atan2(moveY, moveX);
  }

  // Dash activation
  if (input.dashPressed && player.dashCooldown <= 0 && player.dashTimer <= 0) {
    const dirX = moveLen > 0 ? moveX : Math.cos(player.aimAngle);
    const dirY = moveLen > 0 ? moveY : Math.sin(player.aimAngle);
    player.dashDirX = dirX;
    player.dashDirY = dirY;
    player.dashTimer = 0.17;
    player.dashCooldown = 0.9;
    player.squashX = 1.38;
    player.squashY = 0.7;
    spawnParticles(state, player.x, player.y, '#38BDF8', 10, 40, 140, 4);
    events.dashed = true;
  }

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    const dashSpeed = 860;
    player.vx = player.dashDirX * dashSpeed;
    player.vy = player.dashDirY * dashSpeed;
    spawnParticles(state, player.x, player.y, '#7DD3FC', 2, 10, 45, 3);
  } else {
    const targetSpeed = 335;
    const accel = 2200;
    const targetVx = moveX * targetSpeed;
    const targetVy = moveY * targetSpeed;
    const dvx = targetVx - player.vx;
    const dvy = targetVy - player.vy;
    const dvLen = Math.hypot(dvx, dvy);
    const maxStep = accel * dt;
    if (dvLen <= maxStep) {
      player.vx = targetVx;
      player.vy = targetVy;
    } else if (dvLen > 0) {
      player.vx += (dvx / dvLen) * maxStep;
      player.vy += (dvy / dvLen) * maxStep;
    }
  }

  player.x = clamp(
    player.x + player.vx * dt,
    player.radius + 16,
    state.worldWidth - player.radius - 16
  );
  player.y = clamp(
    player.y + player.vy * dt,
    state.hudTopMargin + player.radius + 14,
    state.worldHeight - state.bottomMargin - player.radius - 14
  );

  // Buffered bolt firing
  if (player.fireBufferTimer > 0 && player.fireCooldown <= 0 && state.bolts.length < MAX_BOLTS) {
    player.fireBufferTimer = 0;
    player.fireCooldown = 0.16;
    player.squashX = 0.84;
    player.squashY = 1.18;
    const boltSpeed = 760;
    const cos = Math.cos(player.aimAngle);
    const sin = Math.sin(player.aimAngle);
    state.bolts.push({
      id: state.nextEntityId++,
      x: player.x + cos * (player.radius + 8),
      y: player.y + sin * (player.radius + 8),
      vx: cos * boltSpeed,
      vy: sin * boltSpeed,
      radius: 7,
      life: 1.25,
    });
    events.fired = true;
  }

  // Target capsule drift & bounce
  const target = state.target;
  target.bobPhase += dt * 3.1;
  target.squash += (1 - target.squash) * Math.min(1, dt * 10);
  target.x += target.vx * dt;
  target.y += target.vy * dt;
  const targetMinY = state.hudTopMargin + 48;
  const targetMaxY = Math.max(targetMinY + 100, state.worldHeight - state.bottomMargin - 48);
  if (target.x < 84) {
    target.x = 84;
    target.vx = Math.abs(target.vx);
  } else if (target.x > state.worldWidth - 84) {
    target.x = state.worldWidth - 84;
    target.vx = -Math.abs(target.vx);
  }
  if (target.y < targetMinY) {
    target.y = targetMinY;
    target.vy = Math.abs(target.vy);
  } else if (target.y > targetMaxY) {
    target.y = targetMaxY;
    target.vy = -Math.abs(target.vy);
  }

  // Player collects Target directly
  {
    const dx = player.x - target.x;
    const dy = player.y - target.y;
    const hitDist = player.radius + target.radius;
    if (dx * dx + dy * dy <= hitDist * hitDist) {
      captureTargetWord(state, events);
    }
  }

  // Update Bolts & Bolt Collisions
  for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
    const bolt = state.bolts[i];
    bolt.life -= dt;
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;

    if (
      bolt.life <= 0 ||
      bolt.x < 0 ||
      bolt.x > state.worldWidth ||
      bolt.y < state.hudTopMargin ||
      bolt.y > state.worldHeight - state.bottomMargin
    ) {
      state.bolts.splice(i, 1);
      continue;
    }

    // Check Target hit by Bolt
    {
      const dx = bolt.x - state.target.x;
      const dy = bolt.y - state.target.y;
      const rSum = bolt.radius + state.target.radius;
      if (dx * dx + dy * dy <= rSum * rSum) {
        state.bolts.splice(i, 1);
        captureTargetWord(state, events);
        continue;
      }
    }

    // Check Enemy hit by Bolt
    let consumed = false;
    for (const enemy of state.enemies) {
      if (enemy.dyingTimer > 0) continue;
      const dx = bolt.x - enemy.x;
      const dy = bolt.y - enemy.y;
      const rSum = bolt.radius + enemy.radius;
      if (dx * dx + dy * dy <= rSum * rSum) {
        consumed = true;
        enemy.hp -= 1;
        enemy.hitFlashTimer = 0.1;
        // Knockback impulse
        const invDist = Math.hypot(bolt.vx, bolt.vy) || 1;
        enemy.x = clamp(enemy.x + (bolt.vx / invDist) * 14, 32, state.worldWidth - 32);
        enemy.y = clamp(
          enemy.y + (bolt.vy / invDist) * 14,
          state.hudTopMargin + 32,
          state.worldHeight - state.bottomMargin - 32
        );
        spawnParticles(state, bolt.x, bolt.y, '#FBBF24', 5, 50, 150, 3);
        events.enemyHit = true;

        if (enemy.hp <= 0) {
          enemy.dyingTimer = 0.28;
          const bonus = enemy.kind === 'charger' ? 45 : enemy.kind === 'chaser' ? 30 : 15;
          state.score += bonus;
          state.bestScore = Math.max(state.bestScore, state.score);
          spawnParticles(
            state,
            enemy.x,
            enemy.y,
            enemy.kind === 'charger' ? '#F43F5E' : '#F59E0B',
            12,
            70,
            230,
            4
          );
          addCallout(state, `+${bonus}`, enemy.x, enemy.y - 18, '#FBBF24');
          events.enemyDestroyed = true;
        }
        break;
      }
    }
    if (consumed) {
      state.bolts.splice(i, 1);
    }
  }

  // Update Enemies (3 distinct AI policies + KO dissolve)
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const enemy = state.enemies[i];
    if (enemy.hitFlashTimer > 0) {
      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
    }

    if (enemy.dyingTimer > 0) {
      enemy.dyingTimer -= dt;
      if (enemy.dyingTimer <= 0) {
        state.enemies.splice(i, 1);
      }
      continue;
    }

    enemy.phase += dt * 3.0;
    const enemyMinY = state.hudTopMargin + 38;
    const enemyMaxY = Math.max(enemyMinY + 90, state.worldHeight - state.bottomMargin - 38);

    if (enemy.kind === 'decoy') {
      // Sinusoidal orbital weaver carrying wrong words
      const perpX = -enemy.vy;
      const perpY = enemy.vx;
      const perpLen = Math.hypot(perpX, perpY) || 1;
      const sway = Math.sin(enemy.phase) * 38;
      enemy.x += (enemy.vx + (perpX / perpLen) * sway) * dt;
      enemy.y += (enemy.vy + (perpY / perpLen) * sway) * dt;

      if (enemy.x < 68) {
        enemy.x = 68;
        enemy.vx = Math.abs(enemy.vx);
      } else if (enemy.x > state.worldWidth - 68) {
        enemy.x = state.worldWidth - 68;
        enemy.vx = -Math.abs(enemy.vx);
      }
      if (enemy.y < enemyMinY) {
        enemy.y = enemyMinY;
        enemy.vy = Math.abs(enemy.vy);
      } else if (enemy.y > enemyMaxY) {
        enemy.y = enemyMaxY;
        enemy.vy = -Math.abs(enemy.vy);
      }
    } else if (enemy.kind === 'chaser') {
      // Direct pursuit swarmer
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 78 + state.wave * 10;
      const desiredVx = (dx / dist) * speed;
      const desiredVy = (dy / dist) * speed;
      enemy.vx += (desiredVx - enemy.vx) * Math.min(1, dt * 4.5);
      enemy.vy += (desiredVy - enemy.vy) * Math.min(1, dt * 4.5);
      enemy.x = clamp(enemy.x + enemy.vx * dt, 30, state.worldWidth - 30);
      enemy.y = clamp(enemy.y + enemy.vy * dt, enemyMinY, enemyMaxY);
    } else {
      // Charger with 4-phase state machine: approach -> telegraph (0.55s) -> surge -> recover
      const stage = enemy.chargerStage ?? 'approach';
      enemy.chargerTimer = (enemy.chargerTimer ?? 1) - dt;

      if (stage === 'approach') {
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 82 + state.wave * 6;
        enemy.vx = (dx / dist) * speed;
        enemy.vy = (dy / dist) * speed;
        enemy.x = clamp(enemy.x + enemy.vx * dt, 36, state.worldWidth - 36);
        enemy.y = clamp(enemy.y + enemy.vy * dt, enemyMinY, enemyMaxY);

        if (enemy.chargerTimer <= 0 || dist < 320) {
          enemy.chargerStage = 'telegraph';
          enemy.chargerTimer = 0.55;
          enemy.vx = 0;
          enemy.vy = 0;
          enemy.aimX = player.x;
          enemy.aimY = player.y;
        }
      } else if (stage === 'telegraph') {
        // Track slightly during first half, then lock coordinates
        if ((enemy.chargerTimer ?? 0) > 0.25) {
          enemy.aimX = player.x;
          enemy.aimY = player.y;
        }
        if ((enemy.chargerTimer ?? 0) <= 0) {
          const tx = (enemy.aimX ?? player.x) - enemy.x;
          const ty = (enemy.aimY ?? player.y) - enemy.y;
          const len = Math.hypot(tx, ty) || 1;
          const surgeSpeed = 520 + state.wave * 24;
          enemy.vx = (tx / len) * surgeSpeed;
          enemy.vy = (ty / len) * surgeSpeed;
          enemy.chargerStage = 'surge';
          enemy.chargerTimer = 0.42;
        }
      } else if (stage === 'surge') {
        enemy.x = clamp(enemy.x + enemy.vx * dt, 32, state.worldWidth - 32);
        enemy.y = clamp(enemy.y + enemy.vy * dt, enemyMinY, enemyMaxY);
        if ((enemy.chargerTimer ?? 0) <= 0) {
          enemy.chargerStage = 'recover';
          enemy.chargerTimer = 0.75;
          enemy.vx *= 0.15;
          enemy.vy *= 0.15;
        }
      } else {
        enemy.vx *= 0.9;
        enemy.vy *= 0.9;
        if ((enemy.chargerTimer ?? 0) <= 0) {
          enemy.chargerStage = 'approach';
          enemy.chargerTimer = 1.1;
        }
      }
    }

    // Enemy -> Player collision
    {
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const rSum = player.radius + enemy.radius - 3;
      if (dx * dx + dy * dy <= rSum * rSum) {
        if (enemy.kind === 'decoy' && enemy.label && state.player.invulnTimer <= 0 && state.player.dashTimer <= 0) {
          state.feedback = {
            correct: false,
            text: `"${enemy.label}" was a distractor — find "${state.currentCard.target}"!`,
            timer: 2.6,
          };
        }
        applyDamageToPlayer(state, events);
        // Push enemy back slightly so player doesn't get trapped
        const pushLen = Math.hypot(dx, dy) || 1;
        enemy.x = clamp(enemy.x - (dx / pushLen) * 32, 36, state.worldWidth - 36);
        enemy.y = clamp(enemy.y - (dy / pushLen) * 32, enemyMinY, enemyMaxY);
        if (events.gameOver) {
          break;
        }
      }
    }
  }

  // Wave-paced reinforcement spawning
  state.spawnTimer -= dt;
  const targetEnemyCap = Math.min(MAX_ENEMIES, 3 + state.wave * 2);
  if (state.spawnTimer <= 0 && !events.gameOver) {
    const interval = Math.max(1.35, 3.2 - state.wave * 0.25);
    state.spawnTimer = interval;
    if (state.enemies.length < targetEnemyCap) {
      spawnWaveEnemies(state, 1);
    }
  }

  return events;
}
