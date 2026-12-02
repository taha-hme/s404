import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { WordBlitzAudio } from '../game/wordBlitzAudio';
import {
  computeLeagueXpReward,
  createEmptyInput,
  createWordBlitzState,
  HUD_TOP_SAFE_Y,
  MAX_LIVES,
  MAX_PARTICLES,
  startNewRun,
  stepWordBlitz,
  WORDS_PER_WAVE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type GameInputState,
  type GamePhase,
  type WordBlitzState,
} from '../game/wordBlitzEngine';

const BEST_SCORE_STORAGE_KEY = 's404_word_blitz_best_v1';

interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  wave: number;
  wordsSolved: number;
  waveProgress: number;
  combo: number;
  maxCombo: number;
  lives: number;
  dashReady: boolean;
  clue: string;
  unitLabel: string;
  targetWord: string;
  feedback: { correct: boolean; text: string } | null;
  xpEarned: number;
}

interface WordBlitzGameProps {
  autoStart?: boolean;
  onExit: () => void;
  onAwardXp: (xpDelta: number, summaryTitle: string) => void;
}

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.max(0, Math.floor(score))));
  } catch {
    // ignore storage limits
  }
}

function makeHudSnapshot(state: WordBlitzState, xpEarned = 0): HudSnapshot {
  return {
    phase: state.phase,
    score: state.score,
    bestScore: state.bestScore,
    wave: state.wave,
    wordsSolved: state.wordsSolved,
    waveProgress: state.wordsSolved % WORDS_PER_WAVE,
    combo: state.combo,
    maxCombo: state.maxCombo,
    lives: state.lives,
    dashReady: state.player.dashCooldown <= 0.01,
    clue: state.currentCard.clue,
    unitLabel: state.currentCard.unitLabel,
    targetWord: state.currentCard.target,
    feedback: state.feedback ? { correct: state.feedback.correct, text: state.feedback.text } : null,
    xpEarned,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function computeWorldBounds(viewWidth: number, viewHeight: number): {
  worldWidth: number;
  worldHeight: number;
  hudTopMargin: number;
  bottomMargin: number;
} {
  if (viewHeight > viewWidth * 1.05) {
    const worldWidth = 560;
    const scale = Math.max(0.4, viewWidth / worldWidth);
    const worldHeight = Math.max(760, Math.round(viewHeight / scale));
    const hudTopMargin = Math.round(192 / scale);
    const bottomMargin = Math.round(142 / scale);
    return { worldWidth, worldHeight, hudTopMargin, bottomMargin };
  }
  const scale = Math.min(viewWidth / WORLD_WIDTH, viewHeight / WORLD_HEIGHT);
  const safeHudTop = Math.max(HUD_TOP_SAFE_Y, 166, Math.round(158 / Math.max(0.45, scale)));
  return {
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    hudTopMargin: Math.min(250, safeHudTop),
    bottomMargin: 16,
  };
}

function renderClueWithBlank(clue: string) {
  const parts = clue.split(/_{3,}/);
  if (parts.length === 1) return clue;
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className="inline-block mx-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 border-2 border-emerald-500 font-mono text-sm sm:text-base font-bold text-emerald-900 align-baseline">
          ___
        </span>
      )}
    </span>
  ));
}

function renderArena(
  ctx: CanvasRenderingContext2D,
  state: WordBlitzState,
  input: GameInputState,
  viewWidth: number,
  viewHeight: number
): { scale: number; offsetX: number; offsetY: number } {
  const worldW = state.worldWidth;
  const worldH = state.worldHeight;
  const scale = Math.min(viewWidth / worldW, viewHeight / worldH);
  const renderW = worldW * scale;
  const renderH = worldH * scale;
  const offsetX = (viewWidth - renderW) / 2;
  const offsetY = (viewHeight - renderH) / 2;

  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  ctx.save();
  ctx.translate(
    offsetX + state.shakeOffsetX * scale,
    offsetY + state.shakeOffsetY * scale
  );
  ctx.scale(scale, scale);

  // Arena backdrop
  ctx.fillStyle = '#070D1D';
  ctx.fillRect(0, 0, worldW, worldH);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 80; gx < worldW; gx += 80) {
    ctx.moveTo(gx, state.hudTopMargin);
    ctx.lineTo(gx, worldH - state.bottomMargin);
  }
  for (let gy = state.hudTopMargin + 64; gy < worldH - state.bottomMargin; gy += 64) {
    ctx.moveTo(0, gy);
    ctx.lineTo(worldW, gy);
  }
  ctx.stroke();

  // Playfield border inside HUD safe margin
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
  ctx.lineWidth = 2;
  drawRoundedRect(
    ctx,
    14,
    state.hudTopMargin,
    worldW - 28,
    Math.max(120, worldH - state.hudTopMargin - state.bottomMargin),
    16
  );
  ctx.stroke();

  // Target Word Capsule (matches word-tile look so players genuinely read the Clue!)
  {
    const t = state.target;
    const pulse = Math.sin(t.bobPhase) * 3.5;
    ctx.save();
    ctx.translate(t.x, t.y + pulse * 0.5);

    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    const labelW = Math.max(82, ctx.measureText(t.word).width + 28);
    const boxH = 36;

    ctx.fillStyle = '#122347';
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -labelW / 2, -boxH / 2, labelW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.word, 0, 0.5);
    ctx.restore();
  }

  // Bolts
  ctx.fillStyle = '#E0F2FE';
  for (const bolt of state.bolts) {
    ctx.save();
    ctx.translate(bolt.x, bolt.y);
    ctx.beginPath();
    ctx.arc(0, 0, bolt.radius + 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, bolt.radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = '#BAE6FD';
    ctx.fill();
    ctx.restore();
  }

  // Enemies (3 distinct shapes + telegraphs)
  for (const enemy of state.enemies) {
    ctx.save();
    const alpha = enemy.dyingTimer > 0 ? Math.max(0, enemy.dyingTimer / 0.28) : 1;
    ctx.globalAlpha = alpha;

    // Charger sightline telegraph drawn before body
    if (
      enemy.kind === 'charger' &&
      enemy.chargerStage === 'telegraph' &&
      enemy.dyingTimer <= 0 &&
      enemy.aimX !== undefined &&
      enemy.aimY !== undefined
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(enemy.aimX, enemy.aimY);
      ctx.stroke();
      ctx.setLineDash([]);

      const lockRadius = 14 + Math.max(0, (enemy.chargerTimer ?? 0) * 34);
      ctx.strokeStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(enemy.aimX, enemy.aimY, lockRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(enemy.x, enemy.y);
    const scalePop = enemy.dyingTimer > 0 ? 1 + (1 - alpha) * 0.45 : 1;
    ctx.scale(scalePop, scalePop);
    const flashed = enemy.hitFlashTimer > 0;

    if (enemy.kind === 'decoy') {
      // Decoy word distractor tile (uniform word-card styling so clue comprehension matters)
      const label = enemy.label ?? 'false';
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      const w = Math.max(82, ctx.measureText(label).width + 28);
      const h = 36;
      ctx.fillStyle = flashed ? '#FFFFFF' : '#122347';
      ctx.strokeStyle = flashed ? '#FFFFFF' : '#60A5FA';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flashed ? '#0F172A' : '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
    } else if (enemy.kind === 'chaser') {
      // Swarmer diamond drone
      const r = enemy.radius;
      ctx.rotate(Math.atan2(enemy.vy, enemy.vx));
      ctx.fillStyle = flashed ? '#FFFFFF' : '#7C2D12';
      ctx.strokeStyle = flashed ? '#FFFFFF' : '#FB923C';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(r + 4, 0);
      ctx.lineTo(-r * 0.5, -r * 0.85);
      ctx.lineTo(-r * 0.85, 0);
      ctx.lineTo(-r * 0.5, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Crimson Charger Sentinel (octagonal chassis + lock glow)
      const r = enemy.radius;
      const isWindup = enemy.chargerStage === 'telegraph';
      ctx.fillStyle = flashed ? '#FFFFFF' : isWindup ? '#9F1239' : '#4C0519';
      ctx.strokeStyle = flashed ? '#FFFFFF' : isWindup ? '#FDA4AF' : '#F43F5E';
      ctx.lineWidth = isWindup ? 3.5 : 2.5;
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const ang = (k * Math.PI) / 3 + enemy.phase * 0.25;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // HP pips beneath charger
      for (let p = 0; p < enemy.maxHp; p += 1) {
        ctx.fillStyle = p < enemy.hp ? '#FDA4AF' : 'rgba(255,255,255,0.2)';
        ctx.fillRect(-12 + p * 9, r + 6, 6, 3);
      }
    }

    ctx.restore();
  }

  // Player Scholar-Drone
  {
    const p = state.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.45;
    }

    // Invuln / Dash outer ring
    if (p.dashTimer > 0) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.aimAngle);
    ctx.scale(p.squashX, p.squashY);

    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#0284C7';
    ctx.strokeStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#7DD3FC';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.radius + 6, 0);
    ctx.lineTo(-p.radius * 0.72, -p.radius * 0.88);
    ctx.lineTo(-p.radius * 0.36, 0);
    ctx.lineTo(-p.radius * 0.72, p.radius * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(3, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pooled particles (zero GC)
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    const ratio = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = ratio;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * ratio, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating score/feedback callouts
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  for (const c of state.callouts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life / c.maxLife));
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
  }
  ctx.globalAlpha = 1;

  // Pointer aim crosshair when mouse active during play
  if (state.phase === 'playing' && input.pointerActive) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(input.pointerX, input.pointerY, 10, 0, Math.PI * 2);
    ctx.moveTo(input.pointerX - 15, input.pointerY);
    ctx.lineTo(input.pointerX - 6, input.pointerY);
    ctx.moveTo(input.pointerX + 6, input.pointerY);
    ctx.lineTo(input.pointerX + 15, input.pointerY);
    ctx.moveTo(input.pointerX, input.pointerY - 15);
    ctx.lineTo(input.pointerX, input.pointerY - 6);
    ctx.moveTo(input.pointerX, input.pointerY + 6);
    ctx.lineTo(input.pointerX, input.pointerY + 15);
    ctx.stroke();
  }

  ctx.restore();
  return { scale, offsetX, offsetY };
}

export function WordBlitzGame({ autoStart = false, onExit, onAwardXp }: WordBlitzGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<WordBlitzAudio | null>(null);
  const onAwardXpRef = useRef(onAwardXp);
  onAwardXpRef.current = onAwardXp;
  const inputRef = useRef<GameInputState>(createEmptyInput());
  const keysPressedRef = useRef<Set<string>>(new Set());
  const transformRef = useRef<{ scale: number; offsetX: number; offsetY: number }>({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  const initialBest = readBestScore();
  const initialBounds =
    typeof window !== 'undefined'
      ? computeWorldBounds(
          Math.max(320, window.innerWidth),
          Math.max(320, window.innerHeight)
        )
      : undefined;

  const simRef = useRef<WordBlitzState>(
    createWordBlitzState({
      phase: autoStart ? 'playing' : 'title',
      bestScore: initialBest,
      seed: autoStart ? 404789 : Date.now(),
      ...initialBounds,
    })
  );

  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => makeHudSnapshot(simRef.current, 0));

  const syncHud = useCallback((force = false) => {
    const s = simRef.current;
    setHud((prev) => {
      const xpEarned = s.phase === 'gameover' ? computeLeagueXpReward(s.score, s.wordsSolved) : 0;
      const nextFeedbackText = s.feedback?.text ?? '';
      const prevFeedbackText = prev.feedback?.text ?? '';
      if (
        !force &&
        prev.phase === s.phase &&
        prev.score === s.score &&
        prev.bestScore === s.bestScore &&
        prev.wave === s.wave &&
        prev.wordsSolved === s.wordsSolved &&
        prev.combo === s.combo &&
        prev.lives === s.lives &&
        prev.dashReady === (s.player.dashCooldown <= 0.01) &&
        prev.targetWord === s.target.word &&
        prevFeedbackText === nextFeedbackText &&
        prev.xpEarned === xpEarned
      ) {
        return prev;
      }
      return makeHudSnapshot(s, xpEarned);
    });
  }, []);

  // Mirror phase cleanly on document.body.dataset.state for E2E verification & clean teardown
  useEffect(() => {
    document.body.dataset.state = hud.phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [hud.phase]);

  const awardRunXpIfEligible = useCallback(() => {
    const s = simRef.current;
    if (s.xpAwardedForRun) return 0;
    const reward = computeLeagueXpReward(s.score, s.wordsSolved);
    if (reward <= 0) return 0;
    s.xpAwardedForRun = true;
    onAwardXpRef.current(reward, `Word Blitz · Wave ${s.wave} (${s.wordsSolved} clues)`);
    return reward;
  }, []);

  const handleStartGame = useCallback(() => {
    const best = Math.max(simRef.current.bestScore, readBestScore());
    const rect = containerRef.current?.getBoundingClientRect();
    const bounds = rect
      ? computeWorldBounds(Math.max(320, rect.width), Math.max(320, rect.height))
      : undefined;
    simRef.current = startNewRun(best, Date.now(), bounds);
    keysPressedRef.current.clear();
    inputRef.current = createEmptyInput();
    syncHud(true);
  }, [syncHud]);

  const handleRestartGame = useCallback(() => {
    awardRunXpIfEligible();
    handleStartGame();
  }, [awardRunXpIfEligible, handleStartGame]);

  const handleTogglePause = useCallback(() => {
    const s = simRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      keysPressedRef.current.clear();
      syncHud(true);
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      syncHud(true);
    }
  }, [syncHud]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleExitToLeague = useCallback(() => {
    awardRunXpIfEligible();
    onExit();
  }, [awardRunXpIfEligible, onExit]);

  // Initialize procedural Web Audio + dispose cleanly on unmount
  useEffect(() => {
    const audio = new WordBlitzAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Keyboard bindings & window focus cleanup
  useEffect(() => {
    const syncDirectionalFlags = () => {
      const keys = keysPressedRef.current;
      const inp = inputRef.current;
      inp.up = keys.has('KeyW') || keys.has('ArrowUp');
      inp.down = keys.has('KeyS') || keys.has('ArrowDown');
      inp.left = keys.has('KeyA') || keys.has('ArrowLeft');
      inp.right = keys.has('KeyD') || keys.has('ArrowRight');
      inp.firePressed = keys.has('Space');
      inp.dashPressed = keys.has('ShiftLeft') || keys.has('ShiftRight');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      const phase = simRef.current.phase;

      if ((phase === 'title' || phase === 'gameover') && (e.code === 'Enter' || e.code === 'Space')) {
        if (phase === 'gameover') {
          awardRunXpIfEligible();
        }
        handleStartGame();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (phase === 'playing' || phase === 'paused') {
          handleTogglePause();
          return;
        }
      }

      if (e.code === 'KeyR' && phase !== 'title') {
        handleRestartGame();
        return;
      }

      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      keysPressedRef.current.add(e.code);
      syncDirectionalFlags();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
      syncDirectionalFlags();
    };

    const clearHeldKeys = () => {
      keysPressedRef.current.clear();
      syncDirectionalFlags();
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearHeldKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [awardRunXpIfEligible, handleRestartGame, handleStartGame, handleToggleMute, handleTogglePause]);

  // Responsive canvas sizing + 60fps simulation/render loop
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = container.clientWidth || WORLD_WIDTH;
    let viewH = container.clientHeight || WORLD_HEIGHT;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      viewW = Math.max(320, Math.floor(rect.width));
      viewH = Math.max(320, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const bounds = computeWorldBounds(viewW, viewH);
      const s = simRef.current;
      s.worldWidth = bounds.worldWidth;
      s.worldHeight = bounds.worldHeight;
      s.hudTopMargin = bounds.hudTopMargin;
      s.bottomMargin = bounds.bottomMargin;
      s.player.x = Math.max(40, Math.min(bounds.worldWidth - 40, s.player.x));
      s.player.y = Math.max(
        bounds.hudTopMargin + 40,
        Math.min(bounds.worldHeight - bounds.bottomMargin - 40, s.player.y)
      );
      s.target.x = Math.max(84, Math.min(bounds.worldWidth - 84, s.target.x));
      s.target.y = Math.max(
        bounds.hudTopMargin + 48,
        Math.min(bounds.worldHeight - bounds.bottomMargin - 48, s.target.y)
      );
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const frame = (now: number) => {
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;

      const s = simRef.current;
      const events = stepWordBlitz(s, inputRef.current, rawDt);

      // Single-shot pointer triggers reset after step consumes them
      if (events.fired) audioRef.current?.playFire();
      if (events.dashed) audioRef.current?.playDash();
      if (events.wordCaptured) audioRef.current?.playWordCapture(s.combo);
      if (events.enemyHit && !events.enemyDestroyed) audioRef.current?.playEnemyHit();
      if (events.enemyDestroyed) audioRef.current?.playEnemyDestroy();
      if (events.playerDamaged) audioRef.current?.playDamage();
      if (events.waveCleared) audioRef.current?.playWaveClear();

      if (events.wordCaptured || events.waveCleared || events.gameOver) {
        writeBestScore(s.bestScore);
      }
      if (events.gameOver) {
        awardRunXpIfEligible();
      }

      transformRef.current = renderArena(ctx, s, inputRef.current, viewW, viewH);

      hudSyncAccum += rawDt;
      if (
        events.wordCaptured ||
        events.playerDamaged ||
        events.waveCleared ||
        events.gameOver ||
        hudSyncAccum >= 0.08
      ) {
        hudSyncAccum = 0;
        syncHud();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [awardRunXpIfEligible, syncHud]);

  const mapPointerToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = transformRef.current;
    const s = simRef.current;
    const wx = (clientX - rect.left - offsetX) / (scale || 1);
    const wy = (clientY - rect.top - offsetY) / (scale || 1);
    inputRef.current.pointerActive = true;
    inputRef.current.pointerX = Math.max(0, Math.min(s.worldWidth, wx));
    inputRef.current.pointerY = Math.max(0, Math.min(s.worldHeight, wy));
  };

  return (
    <div
      ref={containerRef}
      data-testid="word-blitz-shell"
      className="relative w-screen h-screen overflow-hidden bg-[#050914] text-slate-100 select-none"
    >
      {/* Dedicated Canvas Layer */}
      <canvas
        ref={canvasRef}
        data-testid="word-blitz-canvas"
        onPointerMove={(e) => mapPointerToWorld(e.clientX, e.clientY)}
        onPointerDown={(e) => {
          mapPointerToWorld(e.clientX, e.clientY);
          if (simRef.current.phase !== 'playing') return;
          if (e.button === 2) {
            inputRef.current.dashPressed = true;
            window.setTimeout(() => {
              inputRef.current.dashPressed = false;
            }, 60);
          } else {
            inputRef.current.firePressed = true;
          }
        }}
        onPointerUp={() => {
          if (!keysPressedRef.current.has('Space')) {
            inputRef.current.firePressed = false;
          }
        }}
        onPointerCancel={() => {
          inputRef.current.firePressed = false;
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="block w-full h-full touch-none cursor-crosshair"
      />

      {/* Active HUD + High-Contrast White Duolingo Clue Card (Solid dark translucent bar, zero backdrop-blur) */}
      {hud.phase !== 'title' && (
        <div
          data-testid="word-blitz-hud"
          className="pointer-events-none absolute top-0 inset-x-0 z-10 flex flex-col items-center"
        >
          <header className="w-full px-3 sm:px-5 py-2 flex items-center justify-between gap-3 bg-[#091022]/96 border-b border-slate-800">
            {/* Left Metrics: Score, Wave, Combo, Lives */}
            <div className="pointer-events-auto flex items-center gap-3 sm:gap-5 shrink-0">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
                <div
                  data-testid="hud-score"
                  className="font-mono text-base sm:text-lg font-bold tabular-nums text-white leading-tight"
                >
                  {hud.score}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Wave</div>
                <div
                  data-testid="hud-wave"
                  className="font-mono text-base sm:text-lg font-bold tabular-nums text-sky-300 leading-tight"
                >
                  {hud.wave}
                </div>
              </div>

              {hud.combo > 1 && (
                <div className="hidden sm:block">
                  <div className="text-[10px] uppercase tracking-wider text-amber-300">Streak</div>
                  <div className="font-mono text-base font-bold tabular-nums text-[#58CC02] leading-tight">
                    x{Math.min(4, 1 + Math.floor((hud.combo - 1) / 2))} ({hud.combo})
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1" aria-label={`Shields remaining: ${hud.lives}`}>
                {Array.from({ length: MAX_LIVES }, (_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < hud.lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Duolingo Segmented Wave Progress Bar */}
            <div className="hidden md:flex items-center gap-1.5 flex-1 max-w-xs" aria-label="Wave word progress">
              {Array.from({ length: WORDS_PER_WAVE }, (_, idx) => {
                const filled = idx < hud.waveProgress;
                const hotStreak = hud.combo >= 3;
                return (
                  <div
                    key={idx}
                    className={`h-2.5 flex-1 rounded-full transition-colors ${
                      filled
                        ? hotStreak
                          ? 'bg-amber-400'
                          : 'bg-[#58CC02]'
                        : 'bg-slate-800'
                    }`}
                  />
                );
              })}
              <span className="ml-1.5 font-mono text-xs text-slate-300 tabular-nums">
                {hud.waveProgress}/{WORDS_PER_WAVE}
              </span>
            </div>

            {/* Right Utility Icon Buttons */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <div
                className={`hidden sm:flex items-center gap-1 mr-1 text-xs font-mono font-semibold ${
                  hud.dashReady ? 'text-sky-300' : 'text-slate-500'
                }`}
                title="Dash cooldown (Shift or Right Click)"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{hud.dashReady ? 'Dash' : '...'}</span>
              </div>

              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                title={muted ? 'Unmute (M)' : 'Mute (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-200 transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label={hud.phase === 'paused' ? 'Resume game (P)' : 'Pause game (P)'}
                title="Pause (P)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleTogglePause();
                }}
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-200 transition-colors"
              >
                {hud.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart run (R)"
                title="Restart (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleRestartGame();
                }}
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-200 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Bright High-Contrast White Clue Spotlight Card */}
          <div className="mt-2 px-3 w-full flex flex-col items-center gap-1.5">
            <div className="max-w-2xl w-full sm:w-auto sm:min-w-[500px] rounded-2xl bg-white border-2 border-slate-200 border-b-4 px-4 sm:px-5 py-2.5 text-center shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
              <div className="text-[11px] font-extrabold tracking-wide uppercase text-emerald-700">
                Question Clue · {hud.unitLabel} · Shoot or Collect the Matching Word
              </div>
              <div
                data-testid="hud-clue"
                className="mt-1 text-base sm:text-lg font-bold leading-snug text-slate-950 break-words"
              >
                {renderClueWithBlank(hud.clue)}
              </div>
            </div>

            {hud.feedback && (
              <div
                data-testid="hud-feedback"
                className={`max-w-xl px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold shadow-md border-b-2 ${
                  hud.feedback.correct
                    ? 'bg-[#58CC02] border-[#46A302] text-white'
                    : 'bg-rose-600 border-rose-800 text-white'
                }`}
              >
                {hud.feedback.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Touch / Mobile Controls during active play on narrow viewports */}
      {hud.phase === 'playing' && (
        <div className="md:hidden absolute bottom-4 inset-x-4 z-10 flex items-end justify-between pointer-events-none">
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5 w-36">
            <div />
            <button
              type="button"
              aria-label="Move up"
              onPointerDown={() => {
                inputRef.current.up = true;
              }}
              onPointerUp={() => {
                inputRef.current.up = false;
              }}
              onPointerLeave={() => {
                inputRef.current.up = false;
              }}
              onPointerCancel={() => {
                inputRef.current.up = false;
              }}
              className="h-11 rounded-lg bg-[#0B1222]/92 border border-slate-700 text-xs font-bold text-slate-200 active:bg-sky-700"
            >
              ▲
            </button>
            <div />
            <button
              type="button"
              aria-label="Move left"
              onPointerDown={() => {
                inputRef.current.left = true;
              }}
              onPointerUp={() => {
                inputRef.current.left = false;
              }}
              onPointerLeave={() => {
                inputRef.current.left = false;
              }}
              onPointerCancel={() => {
                inputRef.current.left = false;
              }}
              className="h-11 rounded-lg bg-[#0B1222]/92 border border-slate-700 text-xs font-bold text-slate-200 active:bg-sky-700"
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Move down"
              onPointerDown={() => {
                inputRef.current.down = true;
              }}
              onPointerUp={() => {
                inputRef.current.down = false;
              }}
              onPointerLeave={() => {
                inputRef.current.down = false;
              }}
              onPointerCancel={() => {
                inputRef.current.down = false;
              }}
              className="h-11 rounded-lg bg-[#0B1222]/92 border border-slate-700 text-xs font-bold text-slate-200 active:bg-sky-700"
            >
              ▼
            </button>
            <button
              type="button"
              aria-label="Move right"
              onPointerDown={() => {
                inputRef.current.right = true;
              }}
              onPointerUp={() => {
                inputRef.current.right = false;
              }}
              onPointerLeave={() => {
                inputRef.current.right = false;
              }}
              onPointerCancel={() => {
                inputRef.current.right = false;
              }}
              className="h-11 rounded-lg bg-[#0B1222]/92 border border-slate-700 text-xs font-bold text-slate-200 active:bg-sky-700"
            >
              ▶
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => {
                inputRef.current.dashPressed = true;
              }}
              onPointerUp={() => {
                inputRef.current.dashPressed = false;
              }}
              onPointerLeave={() => {
                inputRef.current.dashPressed = false;
              }}
              onPointerCancel={() => {
                inputRef.current.dashPressed = false;
              }}
              className="h-12 px-3.5 rounded-xl bg-[#0B1222]/92 border border-sky-600/70 text-xs font-semibold text-sky-300 active:bg-sky-700"
            >
              Dash
            </button>
            <button
              type="button"
              onPointerDown={() => {
                inputRef.current.firePressed = true;
              }}
              onPointerUp={() => {
                inputRef.current.firePressed = false;
              }}
              onPointerLeave={() => {
                inputRef.current.firePressed = false;
              }}
              onPointerCancel={() => {
                inputRef.current.firePressed = false;
              }}
              className="h-12 px-4 rounded-xl bg-blue-600 border border-sky-400 text-xs font-bold text-white active:bg-blue-700"
            >
              Blast
            </button>
          </div>
        </div>
      )}

      {/* Title Screen Overlay (Clean Game Shell, zero backdrop-blur, <= 3 actions) */}
      {hud.phase === 'title' && (
        <div
          data-testid="word-blitz-title"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center bg-[#060B18]/78"
        >
          <div className="max-w-lg w-full space-y-6">
            <div className="flex flex-col items-center gap-3">
              {/* Custom inline SVG Emblem */}
              <svg
                viewBox="0 0 120 72"
                className="w-28 h-16"
                aria-hidden="true"
              >
                <polygon
                  points="60,6 108,36 60,66 12,36"
                  fill="#0B1933"
                  stroke="#38BDF8"
                  strokeWidth="3"
                />
                <polygon points="60,18 82,36 60,54 38,36" fill="#0284C7" />
                <circle cx="60" cy="36" r="7" fill="#34D399" />
              </svg>

              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
                WORD BLITZ
              </h1>
              <p className="text-sm sm:text-base text-slate-300">
                Read the clue at the top — blast or fly into the matching word tile while dodging
                distractor words and drones.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="word-blitz-start"
                onClick={handleStartGame}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-base font-semibold inline-flex items-center gap-2 transition-colors shadow-lg shadow-blue-950/50 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Blitz
              </button>

              <button
                type="button"
                onClick={onExit}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Exit to League
              </button>
            </div>

            <p className="text-xs font-mono text-slate-400">
              WASD / Arrows Move · Space / Click Blast · Shift Dash · P Pause
            </p>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div
          data-testid="word-blitz-pause"
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
          className="absolute inset-0 z-30 flex items-center justify-center px-4 bg-[#050914]/82"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0B1224] p-6 text-center space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
              <p className="text-xs text-slate-400 font-mono">
                Wave {hud.wave} · Score {hud.score}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleRestartGame}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Run
              </button>
              <button
                type="button"
                onClick={handleExitToLeague}
                className="w-full min-h-[44px] rounded-xl border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Exit to League
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {hud.phase === 'gameover' && (
        <div
          data-testid="word-blitz-gameover"
          role="dialog"
          aria-modal="true"
          aria-label="Run complete"
          className="absolute inset-0 z-30 flex items-center justify-center px-4 bg-[#050914]/86"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0B1224] p-6 sm:p-7 text-center space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Run Complete
              </h2>
              <p className="text-sm text-slate-400">
                {hud.xpEarned > 0
                  ? `+${hud.xpEarned} League XP added to your daily progress.`
                  : 'Solve at least 1 clue to earn League XP.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] text-slate-400">Final Score</div>
                <div className="font-mono text-xl font-bold text-white tabular-nums">
                  {hud.score}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] text-slate-400">Personal Best</div>
                <div className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                  {hud.bestScore}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] text-slate-400">Clues Solved</div>
                <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
                  {hud.wordsSolved}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] text-slate-400">Peak Combo</div>
                <div className="font-mono text-xl font-bold text-sky-300 tabular-nums">
                  {hud.maxCombo}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStartGame}
                className="flex-1 min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={handleExitToLeague}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to League
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
