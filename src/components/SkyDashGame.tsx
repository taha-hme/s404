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
import {
  computeSkyDashXpReward,
  computeSkyGroundY,
  createSkyDashState,
  createSkyInput,
  getSkyGateGeometry,
  SKY_HUD_TOP_Y,
  SKY_MAX_LIVES,
  SKY_MAX_PARTICLES,
  SKY_PROMPTS_PER_STAGE,
  SKY_WORLD_HEIGHT,
  SKY_WORLD_WIDTH,
  startNewSkyDashRun,
  stepSkyDash,
  type SkyDashState,
  type SkyInputState,
} from '../game/skyDashEngine';
import { WordBlitzAudio } from '../game/wordBlitzAudio';
import type { GamePhase } from '../game/wordBlitzEngine';

export const SKY_DASH_BEST_SCORE_KEY = 's404_sky_dash_best_v1';

interface SkyHudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  stage: number;
  gatesCleared: number;
  stageProgress: number;
  combo: number;
  maxCombo: number;
  lives: number;
  dashReady: boolean;
  prompt: string;
  unitLabel: string;
  promptId: string;
  feedback: { correct: boolean; text: string } | null;
  xpEarned: number;
}

interface SkyDashGameProps {
  autoStart?: boolean;
  onExit: () => void;
  onAwardXp: (xpDelta: number, summaryTitle: string) => void;
}

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(SKY_DASH_BEST_SCORE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score: number): void {
  try {
    window.localStorage.setItem(SKY_DASH_BEST_SCORE_KEY, String(Math.max(0, Math.floor(score))));
  } catch {
    // ignore storage errors
  }
}

function computeResponsiveBounds(viewWidth: number, viewHeight: number): {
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
    const bottomMargin = Math.round(92 / scale);
    return { worldWidth, worldHeight, hudTopMargin, bottomMargin };
  }
  const scale = Math.min(viewWidth / SKY_WORLD_WIDTH, viewHeight / SKY_WORLD_HEIGHT);
  const safeHudTop = Math.max(SKY_HUD_TOP_Y, 166, Math.round(158 / Math.max(0.45, scale)));
  return {
    worldWidth: SKY_WORLD_WIDTH,
    worldHeight: SKY_WORLD_HEIGHT,
    hudTopMargin: Math.min(250, safeHudTop),
    bottomMargin: 18,
  };
}

function renderPromptWithBlank(prompt: string) {
  const parts = prompt.split(/_{3,}/);
  if (parts.length === 1) return prompt;
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className="inline-block mx-1 px-2.5 py-0.5 rounded-lg bg-sky-100 border-2 border-sky-400 font-mono text-sm sm:text-base font-bold text-sky-900 align-baseline">
          ___
        </span>
      )}
    </span>
  ));
}

function makeHudSnapshot(state: SkyDashState, xpEarned = 0): SkyHudSnapshot {
  return {
    phase: state.phase,
    score: state.score,
    bestScore: state.bestScore,
    stage: state.stage,
    gatesCleared: state.gatesCleared,
    stageProgress: state.gatesCleared % SKY_PROMPTS_PER_STAGE,
    combo: state.combo,
    maxCombo: state.maxCombo,
    lives: state.lives,
    dashReady: state.player.dashCooldown <= 0.01,
    prompt: state.currentPrompt.prompt,
    unitLabel: state.currentPrompt.unitLabel,
    promptId: state.currentPrompt.id,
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

function renderSkyArena(
  ctx: CanvasRenderingContext2D,
  state: SkyDashState,
  viewWidth: number,
  viewHeight: number
): void {
  const worldW = state.worldWidth;
  const worldH = state.worldHeight;
  const scale = Math.min(viewWidth / worldW, viewHeight / worldH);
  const offsetX = (viewWidth - worldW * scale) / 2;
  const offsetY = (viewHeight - worldH * scale) / 2;

  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  ctx.save();
  ctx.translate(
    offsetX + state.shakeOffsetX * scale,
    offsetY + state.shakeOffsetY * scale
  );
  ctx.scale(scale, scale);

  // Sky backdrop
  ctx.fillStyle = '#070E1F';
  ctx.fillRect(0, 0, worldW, worldH);

  // Far parallax skyline silhouettes
  const farOffset = (state.distance * 0.14) % 240;
  ctx.fillStyle = '#0B152C';
  for (let bx = -farOffset - 240; bx < worldW + 240; bx += 120) {
    const h = 90 + ((Math.abs(Math.round(bx + farOffset)) * 37) % 110);
    ctx.fillRect(bx, state.groundY - h, 88, h);
  }

  // Mid parallax towers
  const midOffset = (state.distance * 0.32) % 300;
  ctx.fillStyle = '#101D38';
  for (let bx = -midOffset - 300; bx < worldW + 300; bx += 150) {
    const h = 55 + ((Math.abs(Math.round(bx + midOffset)) * 53) % 85);
    ctx.fillRect(bx, state.groundY - h, 64, h);
  }

  // Horizon / Lane divider synced with physics geometry
  const { topGateY, bottomGateY, laneSplitY } = getSkyGateGeometry(state);
  const playerLane: 'top' | 'bottom' = state.player.y < laneSplitY ? 'top' : 'bottom';

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.moveTo(0, laneSplitY);
  ctx.lineTo(worldW, laneSplitY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ground runway surface + scrolling speed ticks
  ctx.fillStyle = '#0B1325';
  ctx.fillRect(0, state.groundY, worldW, worldH - state.groundY);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, state.groundY);
  ctx.lineTo(worldW, state.groundY);
  ctx.stroke();

  const tickShift = state.distance % 80;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let tx = -tickShift; tx < worldW + 80; tx += 80) {
    ctx.moveTo(tx, state.groundY + 8);
    ctx.lineTo(tx - 16, state.groundY + 26);
  }
  ctx.stroke();

  // Dual Answer Gates
  for (const gate of state.gates) {
    // Vertical gate frame line
    ctx.strokeStyle = gate.resolved ? 'rgba(52, 211, 153, 0.45)' : 'rgba(125, 211, 252, 0.34)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(gate.x, state.hudTopMargin + 12);
    ctx.lineTo(gate.x, state.groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawGateBanner = (
      label: string,
      cy: number,
      lane: 'top' | 'bottom',
      isCorrectLane: boolean
    ) => {
      ctx.save();
      ctx.font = '700 18px "Space Grotesk", "Inter", system-ui, sans-serif';
      const bw = Math.max(122, ctx.measureText(label).width + 36);
      const bh = 46;
      const isSelected = !gate.resolved && playerLane === lane;

      if (gate.resolved) {
        ctx.fillStyle = isCorrectLane ? '#064E3B' : '#4C0519';
        ctx.strokeStyle = isCorrectLane ? '#34D399' : '#FB7185';
        ctx.lineWidth = 3;
      } else if (isSelected) {
        ctx.fillStyle = '#172A4E';
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 3.5;
      } else {
        ctx.fillStyle = '#0F1C36';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
      }

      drawRoundedRect(ctx, gate.x - bw / 2, cy - bh / 2, bw, bh, 12);
      ctx.fill();
      ctx.stroke();

      // Subtle directional lane tag above each gate banner when unresolved
      if (!gate.resolved) {
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = isSelected ? '#FDE68A' : '#94A3B8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lane === 'top' ? 'JUMP ↑' : 'LOW ↓', gate.x, cy - bh / 2 - 4);
      }

      ctx.font = '700 18px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, gate.x, cy + 0.5);
      ctx.restore();
    };

    drawGateBanner(gate.topLabel, topGateY, 'top', gate.correctLane === 'top');
    drawGateBanner(gate.bottomLabel, bottomGateY, 'bottom', gate.correctLane === 'bottom');
  }

  // Bonus XP Crystals
  for (const cr of state.crystals) {
    if (cr.collected) continue;
    const bob = Math.sin(cr.bobPhase) * 4;
    ctx.save();
    ctx.translate(cr.x, cr.y + bob);
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -cr.radius);
    ctx.lineTo(cr.radius * 0.8, 0);
    ctx.lineTo(0, cr.radius);
    ctx.lineTo(-cr.radius * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Obstacles (barrier, orbiter, charger with horizontal red telegraph)
  for (const ob of state.obstacles) {
    if (ob.kind === 'charger' && !ob.surging) {
      // Red laser warning track spanning horizontally across player height
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(32, ob.y);
      ctx.lineTo(worldW - 36, ob.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(worldW - 26, ob.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', worldW - 26, ob.y + 0.5);
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.translate(ob.x, ob.y);
    if (ob.kind === 'barrier') {
      ctx.fillStyle = '#7F1D1D';
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, -ob.width / 2, -ob.height / 2, ob.width, ob.height, 6);
      ctx.fill();
      ctx.stroke();
    } else if (ob.kind === 'orbiter') {
      ctx.fillStyle = '#581C87';
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, ob.width * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Surging interceptor dart
      ctx.fillStyle = '#9F1239';
      ctx.strokeStyle = '#FDA4AF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-ob.width * 0.55, 0);
      ctx.lineTo(ob.width * 0.45, -ob.height * 0.5);
      ctx.lineTo(ob.width * 0.25, 0);
      ctx.lineTo(ob.width * 0.45, ob.height * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Player Sky Glider
  {
    const p = state.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.45;
    }

    if (p.dashTimer > 0) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.tiltAngle);
    ctx.scale(p.squashX, p.squashY);

    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#D97706';
    ctx.strokeStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#FDE68A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.radius + 8, 2);
    ctx.lineTo(-p.radius * 0.85, -p.radius * 0.85);
    ctx.lineTo(-p.radius * 0.45, 0);
    ctx.lineTo(-p.radius * 0.85, p.radius * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(3, -1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pooled particles
  for (let i = 0; i < SKY_MAX_PARTICLES; i += 1) {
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

  // Floating feedback callouts
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  for (const c of state.callouts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life / c.maxLife));
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

export function SkyDashGame({ autoStart = false, onExit, onAwardXp }: SkyDashGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<WordBlitzAudio | null>(null);
  const onAwardXpRef = useRef(onAwardXp);
  onAwardXpRef.current = onAwardXp;
  const inputRef = useRef<SkyInputState>(createSkyInput());
  const keysPressedRef = useRef<Set<string>>(new Set());

  const initialBounds =
    typeof window !== 'undefined'
      ? computeResponsiveBounds(
          Math.max(320, window.innerWidth),
          Math.max(320, window.innerHeight)
        )
      : undefined;

  const simRef = useRef<SkyDashState>(
    createSkyDashState({
      phase: autoStart ? 'playing' : 'title',
      bestScore: readBestScore(),
      seed: autoStart ? 708901 : Date.now(),
      ...initialBounds,
    })
  );

  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<SkyHudSnapshot>(() => makeHudSnapshot(simRef.current, 0));

  const syncHud = useCallback((force = false) => {
    const s = simRef.current;
    setHud((prev) => {
      const xpEarned = s.phase === 'gameover' ? computeSkyDashXpReward(s.score, s.gatesCleared) : 0;
      const nextFeedbackText = s.feedback?.text ?? '';
      const prevFeedbackText = prev.feedback?.text ?? '';
      if (
        !force &&
        prev.phase === s.phase &&
        prev.score === s.score &&
        prev.bestScore === s.bestScore &&
        prev.stage === s.stage &&
        prev.gatesCleared === s.gatesCleared &&
        prev.combo === s.combo &&
        prev.lives === s.lives &&
        prev.dashReady === (s.player.dashCooldown <= 0.01) &&
        prev.promptId === s.currentPrompt.id &&
        prevFeedbackText === nextFeedbackText &&
        prev.xpEarned === xpEarned
      ) {
        return prev;
      }
      return makeHudSnapshot(s, xpEarned);
    });
  }, []);

  useEffect(() => {
    document.body.dataset.state = hud.phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [hud.phase]);

  const awardRunXpIfEligible = useCallback(() => {
    const s = simRef.current;
    if (s.xpAwardedForRun) return 0;
    const reward = computeSkyDashXpReward(s.score, s.gatesCleared);
    if (reward <= 0) return 0;
    s.xpAwardedForRun = true;
    onAwardXpRef.current(reward, `Sky Dash · Stage ${s.stage} (${s.gatesCleared} gates)`);
    return reward;
  }, []);

  const handleStartGame = useCallback(() => {
    const best = Math.max(simRef.current.bestScore, readBestScore());
    const rect = containerRef.current?.getBoundingClientRect();
    const bounds = rect
      ? computeResponsiveBounds(Math.max(320, rect.width), Math.max(320, rect.height))
      : undefined;
    simRef.current = startNewSkyDashRun(best, Date.now(), bounds);
    keysPressedRef.current.clear();
    inputRef.current = createSkyInput();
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

  useEffect(() => {
    const audio = new WordBlitzAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const syncHeldFlags = () => {
      const keys = keysPressedRef.current;
      inputRef.current.jumpHeld = keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp');
      inputRef.current.diveHeld = keys.has('KeyS') || keys.has('ArrowDown');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      const phase = simRef.current.phase;

      if ((phase === 'title' || phase === 'gameover') && (e.code === 'Enter' || e.code === 'Space')) {
        if (phase === 'gameover') awardRunXpIfEligible();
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

      if (!e.repeat) {
        if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
          inputRef.current.jumpJustPressed = true;
        }
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyD' || e.code === 'ArrowRight') {
          inputRef.current.dashJustPressed = true;
        }
      }

      keysPressedRef.current.add(e.code);
      syncHeldFlags();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
      syncHeldFlags();
    };

    const clearHeldKeys = () => {
      keysPressedRef.current.clear();
      syncHeldFlags();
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

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = container.clientWidth || SKY_WORLD_WIDTH;
    let viewH = container.clientHeight || SKY_WORLD_HEIGHT;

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

      const bounds = computeResponsiveBounds(viewW, viewH);
      const s = simRef.current;
      const oldGroundY = s.groundY;
      const nextGroundY = computeSkyGroundY(bounds.worldHeight, bounds.bottomMargin);
      s.worldWidth = bounds.worldWidth;
      s.worldHeight = bounds.worldHeight;
      s.hudTopMargin = bounds.hudTopMargin;
      s.groundY = nextGroundY;
      s.player.x = Math.round(bounds.worldWidth * 0.2);

      if (s.player.onGround) {
        s.player.y = nextGroundY - s.player.radius;
      } else {
        s.player.y = Math.min(s.player.y, nextGroundY - s.player.radius);
      }

      if (oldGroundY !== nextGroundY) {
        const deltaY = nextGroundY - oldGroundY;
        for (const ob of s.obstacles) {
          if (ob.kind === 'barrier') {
            ob.y = nextGroundY - 26;
            ob.baseY = ob.y;
          } else {
            ob.y = Math.max(s.hudTopMargin + 48, Math.min(nextGroundY - 34, ob.y + deltaY * 0.5));
            ob.baseY = ob.y;
          }
        }
        for (const cr of s.crystals) {
          cr.y = Math.max(s.hudTopMargin + 36, Math.min(nextGroundY - 36, cr.y + deltaY));
        }
      }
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
      const events = stepSkyDash(s, inputRef.current, rawDt);
      inputRef.current.jumpJustPressed = false;
      inputRef.current.dashJustPressed = false;

      if (events.jumped) audioRef.current?.playFire();
      if (events.doubleJumped) audioRef.current?.playDash();
      if (events.dashed) audioRef.current?.playDash();
      if (events.crystalCollected) audioRef.current?.playEnemyHit();
      if (events.gateCorrect) audioRef.current?.playWordCapture(s.combo);
      if (events.playerDamaged) audioRef.current?.playDamage();
      if (events.stageUp) audioRef.current?.playWaveClear();

      if (events.gateCorrect || events.stageUp || events.gameOver) {
        writeBestScore(s.bestScore);
      }
      if (events.gameOver) {
        awardRunXpIfEligible();
      }

      renderSkyArena(ctx, s, viewW, viewH);

      hudSyncAccum += rawDt;
      if (
        events.gateCorrect ||
        events.gateWrong ||
        events.playerDamaged ||
        events.stageUp ||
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

  return (
    <div
      ref={containerRef}
      data-testid="sky-dash-shell"
      className="relative w-screen h-screen overflow-hidden bg-[#050914] text-slate-100 select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="sky-dash-canvas"
        onPointerDown={(e) => {
          if (simRef.current.phase !== 'playing') return;
          if (e.button === 2) {
            inputRef.current.dashJustPressed = true;
          } else {
            inputRef.current.jumpJustPressed = true;
            inputRef.current.jumpHeld = true;
          }
        }}
        onPointerUp={() => {
          if (!keysPressedRef.current.has('Space') && !keysPressedRef.current.has('KeyW')) {
            inputRef.current.jumpHeld = false;
          }
        }}
        onPointerCancel={() => {
          inputRef.current.jumpHeld = false;
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="block w-full h-full touch-none cursor-pointer"
      />

      {/* Active HUD + High-Contrast White Duolingo Question Card (Zero backdrop-blur) */}
      {hud.phase !== 'title' && (
        <div
          data-testid="sky-dash-hud"
          className="pointer-events-none absolute top-0 inset-x-0 z-10 flex flex-col items-center"
        >
          <header className="w-full px-3 sm:px-5 py-2 flex items-center justify-between gap-3 bg-[#091022]/96 border-b border-slate-800">
            <div className="pointer-events-auto flex items-center gap-3 sm:gap-5 shrink-0">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
                <div
                  data-testid="sky-hud-score"
                  className="font-mono text-base sm:text-lg font-bold tabular-nums text-white leading-tight"
                >
                  {hud.score}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Stage</div>
                <div
                  data-testid="sky-hud-stage"
                  className="font-mono text-base sm:text-lg font-bold tabular-nums text-amber-300 leading-tight"
                >
                  {hud.stage}
                </div>
              </div>

              {hud.combo > 1 && (
                <div className="hidden sm:block">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-300">Streak</div>
                  <div className="font-mono text-base font-bold tabular-nums text-[#58CC02] leading-tight">
                    x{Math.min(4, 1 + Math.floor((hud.combo - 1) / 2))} ({hud.combo})
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1" aria-label={`Shields remaining: ${hud.lives}`}>
                {Array.from({ length: SKY_MAX_LIVES }, (_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < hud.lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Duolingo Segmented Stage Progress Bar */}
            <div className="hidden md:flex items-center gap-1.5 flex-1 max-w-xs" aria-label="Stage gate progress">
              {Array.from({ length: SKY_PROMPTS_PER_STAGE }, (_, idx) => {
                const filled = idx < hud.stageProgress;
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
                {hud.stageProgress}/{SKY_PROMPTS_PER_STAGE}
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <div
                className={`hidden sm:flex items-center gap-1 mr-1 text-xs font-mono font-semibold ${
                  hud.dashReady ? 'text-amber-300' : 'text-slate-500'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{hud.dashReady ? 'Dash' : '...'}</span>
              </div>

              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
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

          {/* Bright High-Contrast White Question Spotlight Card */}
          <div className="mt-2 px-3 w-full flex flex-col items-center gap-1.5">
            <div className="max-w-2xl w-full sm:w-auto sm:min-w-[500px] rounded-2xl bg-white border-2 border-slate-200 border-b-4 px-4 sm:px-5 py-2.5 text-center shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
              <div className="text-[11px] font-extrabold tracking-wide uppercase text-sky-700">
                Question · {hud.unitLabel} · Jump ↑ Top Gate or Stay Low ↓ Bottom Gate
              </div>
              <div
                data-testid="sky-hud-prompt"
                className="mt-1 text-base sm:text-lg font-bold leading-snug text-slate-950 break-words"
              >
                {renderPromptWithBlank(hud.prompt)}
              </div>
            </div>

            {hud.feedback && (
              <div
                data-testid="sky-hud-feedback"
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

      {/* Mobile Touch Controls */}
      {hud.phase === 'playing' && (
        <div className="md:hidden absolute bottom-4 inset-x-4 z-10 flex items-center justify-between gap-3 pointer-events-none">
          <button
            type="button"
            data-testid="sky-mobile-dive"
            onPointerDown={() => {
              inputRef.current.diveHeld = true;
            }}
            onPointerUp={() => {
              inputRef.current.diveHeld = false;
            }}
            onPointerLeave={() => {
              inputRef.current.diveHeld = false;
            }}
            onPointerCancel={() => {
              inputRef.current.diveHeld = false;
            }}
            className="pointer-events-auto h-12 px-5 rounded-xl bg-[#0B1222]/92 border border-slate-700 text-xs font-semibold text-slate-200 active:bg-slate-700"
          >
            Dive ↓
          </button>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              data-testid="sky-mobile-dash"
              onPointerDown={() => {
                inputRef.current.dashJustPressed = true;
              }}
              className="h-12 px-4 rounded-xl bg-[#0B1222]/92 border border-amber-500/70 text-xs font-semibold text-amber-300 active:bg-amber-700"
            >
              Dash
            </button>
            <button
              type="button"
              data-testid="sky-mobile-jump"
              onPointerDown={() => {
                inputRef.current.jumpJustPressed = true;
                inputRef.current.jumpHeld = true;
              }}
              onPointerUp={() => {
                inputRef.current.jumpHeld = false;
              }}
              onPointerLeave={() => {
                inputRef.current.jumpHeld = false;
              }}
              onPointerCancel={() => {
                inputRef.current.jumpHeld = false;
              }}
              className="h-12 px-6 rounded-xl bg-amber-500 border border-amber-300 text-xs font-bold text-slate-950 active:bg-amber-400"
            >
              Jump ↑
            </button>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <div
          data-testid="sky-dash-title"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center bg-[#060B18]/78"
        >
          <div className="max-w-lg w-full space-y-6">
            <div className="flex flex-col items-center gap-3">
              <svg viewBox="0 0 120 72" className="w-28 h-16" aria-hidden="true">
                <polygon
                  points="18,48 96,36 28,16 36,34"
                  fill="#D97706"
                  stroke="#FDE68A"
                  strokeWidth="3"
                />
                <circle cx="62" cy="34" r="6" fill="#38BDF8" />
                <line x1="8" y1="58" x2="112" y2="58" stroke="#38BDF8" strokeWidth="2.5" />
              </svg>

              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
                SKY DASH
              </h1>
              <p className="text-sm sm:text-base text-slate-300">
                Read the sentence at the top, jump for the high gate or stay low for the bottom
                gate to pick the right Units 7–9 word, and dodge red interceptors.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="sky-dash-start"
                onClick={handleStartGame}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-base font-bold inline-flex items-center gap-2 transition-colors shadow-lg shadow-amber-950/40 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Glider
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
              Space / W / Up Jump (x2) · S / Down Dive · Shift / Right Dash · P Pause
            </p>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div
          data-testid="sky-dash-pause"
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
          className="absolute inset-0 z-30 flex items-center justify-center px-4 bg-[#050914]/82"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0B1224] p-6 text-center space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
              <p className="text-xs text-slate-400 font-mono">
                Stage {hud.stage} · Score {hud.score}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2"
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

      {/* Game Over Modal */}
      {hud.phase === 'gameover' && (
        <div
          data-testid="sky-dash-gameover"
          role="dialog"
          aria-modal="true"
          aria-label="Flight complete"
          className="absolute inset-0 z-30 flex items-center justify-center px-4 bg-[#050914]/86"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0B1224] p-6 sm:p-7 text-center space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Flight Complete
              </h2>
              <p className="text-sm text-slate-400">
                {hud.xpEarned > 0
                  ? `+${hud.xpEarned} League XP added to your daily progress.`
                  : 'Clear at least 1 grammar gate to earn League XP.'}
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
                <div className="text-[11px] text-slate-400">Gates Cleared</div>
                <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
                  {hud.gatesCleared}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] text-slate-400">Peak Streak</div>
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
                className="flex-1 min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Fly Again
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
