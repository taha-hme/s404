import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  checkCurrentChallenge,
  computePhraseSprintXpReward,
  continueToNextRound,
  createLinguaSprintState,
  getCurrentLinguaChallenge,
  PHRASE_SPRINT_MAX_HEARTS,
  PHRASE_SPRINT_ROUNDS,
  selectMatchTile,
  selectQuickPickOption,
  startNewLinguaSprintRun,
  toggleSentenceWordToken,
  type LinguaSprintState,
} from '../game/linguaSprintEngine';
import { WordBlitzAudio } from '../game/wordBlitzAudio';

export const PHRASE_SPRINT_BEST_SCORE_KEY = 's404_phrase_sprint_best_v1';

interface LinguaSprintGameProps {
  autoStart?: boolean;
  onExit: () => void;
  onAwardXp: (xpDelta: number, summaryTitle: string) => void;
}

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(PHRASE_SPRINT_BEST_SCORE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score: number): void {
  try {
    window.localStorage.setItem(
      PHRASE_SPRINT_BEST_SCORE_KEY,
      String(Math.max(0, Math.floor(score)))
    );
  } catch {
    // ignore storage errors
  }
}

function renderPromptWithSlot(prompt: string) {
  const parts = prompt.split(/_{3,}/);
  if (parts.length === 1) return prompt;
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className="inline-block mx-1.5 px-3 py-0.5 rounded-lg bg-sky-100 border-2 border-sky-400 font-mono text-base sm:text-lg font-bold text-sky-900 align-baseline">
          ___
        </span>
      )}
    </span>
  ));
}

export function LinguaSprintGame({
  autoStart = false,
  onExit,
  onAwardXp,
}: LinguaSprintGameProps) {
  const audioRef = useRef<WordBlitzAudio | null>(null);
  const onAwardXpRef = useRef(onAwardXp);
  onAwardXpRef.current = onAwardXp;

  const [muted, setMuted] = useState(false);
  const [sim, setSim] = useState<LinguaSprintState>(() =>
    createLinguaSprintState({
      phase: autoStart ? 'playing' : 'title',
      bestScore: readBestScore(),
      seed: autoStart ? 919203 : Date.now(),
    })
  );

  // Ref mirror so keyboard shortcuts read fresh state without stale closures
  const simRef = useRef(sim);
  simRef.current = sim;

  useEffect(() => {
    document.body.dataset.state = sim.phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [sim.phase]);

  useEffect(() => {
    const audio = new WordBlitzAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const awardRunXpIfEligible = useCallback((s: LinguaSprintState) => {
    if (s.xpAwardedForRun) return 0;
    const xp = computePhraseSprintXpReward(s.score, s.correctCount);
    if (xp <= 0) return 0;
    s.xpAwardedForRun = true;
    onAwardXpRef.current(
      xp,
      `Phrase Sprint · ${s.correctCount}/${PHRASE_SPRINT_ROUNDS} rounds (${s.score} pts)`
    );
    return xp;
  }, []);

  const mutateSim = useCallback((fn: (draft: LinguaSprintState) => void) => {
    setSim((prev) => {
      const next: LinguaSprintState = {
        ...prev,
        mistakes: [...prev.mistakes],
        matchLeft: prev.matchLeft.map((m) => ({ ...m })),
        matchRight: prev.matchRight.map((m) => ({ ...m })),
        wordBank: [...prev.wordBank],
        selectedTrayIds: [...prev.selectedTrayIds],
        feedback: prev.feedback ? { ...prev.feedback } : null,
      };
      fn(next);
      return next;
    });
  }, []);

  const handleStart = useCallback(() => {
    const best = Math.max(simRef.current.bestScore, readBestScore());
    setSim(startNewLinguaSprintRun(best, Date.now()));
  }, []);

  const handleTogglePause = useCallback(() => {
    mutateSim((draft) => {
      if (draft.phase === 'playing') draft.phase = 'paused';
      else if (draft.phase === 'paused') draft.phase = 'playing';
    });
  }, [mutateSim]);

  const handleRestart = useCallback(() => {
    awardRunXpIfEligible(simRef.current);
    handleStart();
  }, [awardRunXpIfEligible, handleStart]);

  const handleExit = useCallback(() => {
    awardRunXpIfEligible(simRef.current);
    onExit();
  }, [awardRunXpIfEligible, onExit]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectMatch = useCallback(
    (side: 'left' | 'right', pairId: string) => {
      mutateSim((draft) => {
        const res = selectMatchTile(draft, side, pairId);
        if (res.matchedPair) {
          audioRef.current?.playWordCapture(draft.streak);
          writeBestScore(draft.bestScore);
        } else if (res.mismatched) {
          audioRef.current?.playDamage();
        } else {
          audioRef.current?.playFire();
        }
        if (res.roundCleared) {
          audioRef.current?.playWaveClear();
        }
      });
    },
    [mutateSim]
  );

  const handleToggleWordToken = useCallback(
    (tokenId: string) => {
      audioRef.current?.playFire();
      mutateSim((draft) => {
        toggleSentenceWordToken(draft, tokenId);
      });
    },
    [mutateSim]
  );

  const handleClearTray = useCallback(() => {
    mutateSim((draft) => {
      if (draft.feedback === null) {
        draft.selectedTrayIds = [];
      }
    });
  }, [mutateSim]);

  const handleSelectQuickPick = useCallback(
    (idx: number) => {
      audioRef.current?.playFire();
      mutateSim((draft) => {
        selectQuickPickOption(draft, idx);
      });
    },
    [mutateSim]
  );

  const handleCheck = useCallback(() => {
    mutateSim((draft) => {
      const res = checkCurrentChallenge(draft);
      if (!res.checked) return;
      if (res.correct) {
        audioRef.current?.playWordCapture(draft.streak);
        writeBestScore(draft.bestScore);
      } else {
        audioRef.current?.playDamage();
      }
    });
  }, [mutateSim]);

  const handleContinue = useCallback(() => {
    mutateSim((draft) => {
      continueToNextRound(draft);
      if (draft.phase === 'gameover') {
        writeBestScore(draft.bestScore);
        awardRunXpIfEligible(draft);
        if (draft.hearts > 0) {
          audioRef.current?.playWaveClear();
        }
      }
    });
  }, [awardRunXpIfEligible, mutateSim]);

  // Keyboard shortcuts (Enter/Space submit or advance, 1-4 quick pick, P pause, M mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const current = simRef.current;
      if ((current.phase === 'title' || current.phase === 'gameover') && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        if (current.phase === 'gameover') awardRunXpIfEligible(current);
        handleStart();
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (current.phase === 'playing' || current.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }
      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }
      if (current.phase !== 'playing') return;

      const challenge = getCurrentLinguaChallenge(current);
      if (!challenge) return;

      if (current.feedback && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleContinue();
        return;
      }

      if (!current.feedback && challenge.kind === 'quick_pick') {
        if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
          const idx = Number(e.code.replace('Digit', '')) - 1;
          handleSelectQuickPick(idx);
          return;
        }
        if (e.code === 'Enter' && current.selectedOptionIndex !== null) {
          e.preventDefault();
          handleCheck();
          return;
        }
      }

      if (
        !current.feedback &&
        challenge.kind === 'sentence_builder' &&
        e.code === 'Enter' &&
        current.selectedTrayIds.length > 0
      ) {
        e.preventDefault();
        handleCheck();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    awardRunXpIfEligible,
    handleCheck,
    handleContinue,
    handleSelectQuickPick,
    handleStart,
    handleToggleMute,
    handleTogglePause,
  ]);

  const challenge = getCurrentLinguaChallenge(sim);
  const xpEarned =
    sim.phase === 'gameover'
      ? computePhraseSprintXpReward(sim.score, sim.correctCount)
      : 0;
  const completedSteps = sim.feedback ? sim.roundIndex + 1 : sim.roundIndex;
  const accuracyPct = Math.round(
    (sim.correctCount / Math.max(1, sim.phase === 'gameover' && sim.hearts <= 0 ? sim.roundIndex + 1 : PHRASE_SPRINT_ROUNDS)) *
      100
  );

  const canCheck =
    !!challenge &&
    !sim.feedback &&
    ((challenge.kind === 'quick_pick' && sim.selectedOptionIndex !== null) ||
      (challenge.kind === 'sentence_builder' && sim.selectedTrayIds.length > 0));

  return (
    <div
      data-testid="phrase-sprint-shell"
      className="min-h-screen w-full bg-[#070E1F] text-slate-100 flex flex-col justify-between select-none"
    >
      {/* Top Lesson HUD Bar */}
      {sim.phase !== 'title' && (
        <header
          data-testid="phrase-sprint-hud"
          className="w-full px-4 sm:px-6 py-3 bg-[#091022] border-b border-slate-800"
        >
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handleExit}
              aria-label="Exit to League"
              className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-300 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Duolingo Segmented Progress Bar */}
            <div className="flex-1 flex items-center gap-1.5" aria-label="Lesson progress">
              {Array.from({ length: PHRASE_SPRINT_ROUNDS }, (_, idx) => {
                const filled = idx < completedSteps;
                const hot = sim.streak >= 3;
                return (
                  <div
                    key={idx}
                    className={`h-3 flex-1 rounded-full transition-colors ${
                      filled ? (hot ? 'bg-amber-400' : 'bg-[#58CC02]') : 'bg-slate-800'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              {sim.streak >= 2 && (
                <div className="hidden sm:inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                  <Flame className="w-4 h-4 fill-amber-400" />
                  <span>{sim.streak}</span>
                </div>
              )}

              <div className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
                <span data-testid="sprint-hud-score">{sim.score}</span>
                <span className="text-xs text-slate-400 ml-1">pts</span>
              </div>

              <div className="flex items-center gap-1" aria-label={`Hearts: ${sim.hearts}`}>
                {Array.from({ length: PHRASE_SPRINT_MAX_HEARTS }, (_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < sim.hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                onClick={handleToggleMute}
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                aria-label="Pause lesson (P)"
                onClick={handleTogglePause}
                className="w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                {sim.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Active Challenge Stage */}
      {sim.phase === 'playing' && challenge && (
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col justify-center gap-6">
          {/* Bright High-Contrast Question Card */}
          <section className="rounded-2xl bg-white border-2 border-slate-200 border-b-4 px-5 py-4 sm:px-6 sm:py-5 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-700">
              <span>{challenge.unitLabel}</span>
              <span className="font-mono text-slate-500">
                Challenge {sim.roundIndex + 1} of {PHRASE_SPRINT_ROUNDS}
              </span>
            </div>
            <h2
              data-testid="sprint-prompt"
              className="mt-1.5 text-lg sm:text-2xl font-bold text-slate-950 leading-snug"
            >
              {challenge.kind === 'quick_pick'
                ? renderPromptWithSlot(challenge.prompt)
                : challenge.prompt}
            </h2>
          </section>

          {/* Interactive Round Body */}
          {challenge.kind === 'match_pairs' && (
            <section
              data-testid="sprint-match-board"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
            >
              <div className="space-y-2.5">
                {sim.matchLeft.map((item) => {
                  const selected = sim.selectedLeftPairId === item.pairId;
                  return (
                    <button
                      key={`L-${item.pairId}`}
                      type="button"
                      disabled={item.matched || sim.feedback !== null}
                      onClick={() => handleSelectMatch('left', item.pairId)}
                      className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border-2 border-b-4 text-left text-sm sm:text-base font-semibold transition-all cursor-pointer ${
                        item.matched
                          ? 'bg-emerald-950/60 border-[#58CC02] text-emerald-300 opacity-65 cursor-default'
                          : selected
                          ? 'bg-sky-600 border-sky-300 text-white'
                          : 'bg-[#111D38] border-slate-700 hover:border-sky-400 text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {sim.matchRight.map((item) => {
                  const selected = sim.selectedRightPairId === item.pairId;
                  return (
                    <button
                      key={`R-${item.pairId}`}
                      type="button"
                      disabled={item.matched || sim.feedback !== null}
                      onClick={() => handleSelectMatch('right', item.pairId)}
                      className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border-2 border-b-4 text-center text-sm sm:text-base font-bold transition-all cursor-pointer ${
                        item.matched
                          ? 'bg-emerald-950/60 border-[#58CC02] text-emerald-300 opacity-65 cursor-default'
                          : selected
                          ? 'bg-sky-600 border-sky-300 text-white'
                          : 'bg-[#111D38] border-slate-700 hover:border-sky-400 text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {sim.mismatchPairFlash && (
                <p className="sm:col-span-2 text-center text-xs font-semibold text-rose-400">
                  Not a match — check the meaning carefully and try another pair.
                </p>
              )}
            </section>
          )}

          {challenge.kind === 'sentence_builder' && (
            <section data-testid="sprint-sentence-builder" className="space-y-5">
              {/* Sentence Construction Tray */}
              <div className="min-h-[82px] rounded-2xl border-2 border-dashed border-slate-700 bg-[#0C1730] p-3.5 flex flex-wrap items-center gap-2">
                {sim.selectedTrayIds.length === 0 ? (
                  <span className="text-sm text-slate-400 px-1">
                    Tap word tiles below in order to build your English sentence...
                  </span>
                ) : (
                  sim.selectedTrayIds.map((tokId) => {
                    const tok = sim.wordBank.find((t) => t.id === tokId);
                    if (!tok) return null;
                    return (
                      <button
                        key={tokId}
                        type="button"
                        disabled={sim.feedback !== null}
                        onClick={() => handleToggleWordToken(tokId)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border-2 border-slate-300 border-b-4 text-slate-900 font-bold text-sm sm:text-base active:translate-y-0.5 cursor-pointer"
                      >
                        {tok.word}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Word Bank Tiles */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {sim.wordBank.map((tok) => {
                  const used = sim.selectedTrayIds.includes(tok.id);
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      disabled={used || sim.feedback !== null}
                      onClick={() => handleToggleWordToken(tok.id)}
                      className={`min-h-[46px] px-4 py-2 rounded-xl border-2 border-b-4 text-sm sm:text-base font-bold transition-all ${
                        used
                          ? 'bg-slate-900 border-slate-800 text-transparent cursor-default'
                          : 'bg-[#122244] border-slate-600 hover:border-sky-400 text-white active:translate-y-0.5 cursor-pointer'
                      }`}
                    >
                      {tok.word}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {challenge.kind === 'quick_pick' && (
            <section
              data-testid="sprint-quick-pick"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {challenge.options.map((opt, idx) => {
                const selected = sim.selectedOptionIndex === idx;
                const showResult = sim.feedback !== null;
                const isCorrectOpt = idx === challenge.correctIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={showResult}
                    onClick={() => handleSelectQuickPick(idx)}
                    className={`min-h-[58px] px-4 py-3 rounded-2xl border-2 border-b-4 text-left flex items-center gap-3 text-base font-bold transition-all cursor-pointer ${
                      showResult && isCorrectOpt
                        ? 'bg-[#58CC02] border-[#46A302] text-white'
                        : showResult && selected && !isCorrectOpt
                        ? 'bg-rose-600 border-rose-800 text-white'
                        : selected
                        ? 'bg-sky-600 border-sky-300 text-white'
                        : 'bg-[#122244] border-slate-700 hover:border-sky-400 text-white'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                        selected || (showResult && isCorrectOpt)
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </section>
          )}
        </main>
      )}

      {/* Duolingo-Style Check & Feedback Bottom Drawer */}
      {sim.phase === 'playing' && challenge && (
        <footer
          data-testid="sprint-bottom-drawer"
          className={`w-full border-t px-4 sm:px-6 py-4 transition-colors ${
            sim.feedback
              ? sim.feedback.correct
                ? 'bg-emerald-950 border-emerald-700'
                : 'bg-rose-950 border-rose-800'
              : 'bg-[#091022] border-slate-800'
          }`}
        >
          <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {sim.feedback ? (
              <>
                <div className="space-y-1">
                  <div
                    data-testid="sprint-feedback-headline"
                    className={`text-base sm:text-lg font-bold flex items-center gap-2 ${
                      sim.feedback.correct ? 'text-[#58CC02]' : 'text-rose-300'
                    }`}
                  >
                    {sim.feedback.correct ? (
                      <Check className="w-5 h-5 shrink-0" />
                    ) : (
                      <X className="w-5 h-5 shrink-0" />
                    )}
                    <span>{sim.feedback.headline}</span>
                  </div>
                  <p className="text-sm text-slate-200">{sim.feedback.explanation}</p>
                </div>

                <button
                  type="button"
                  data-testid="sprint-continue-btn"
                  onClick={handleContinue}
                  className={`min-h-[48px] px-7 py-2.5 rounded-xl border-b-4 text-sm font-bold uppercase tracking-wide shrink-0 cursor-pointer ${
                    sim.feedback.correct
                      ? 'bg-[#58CC02] hover:bg-[#61DA04] border-[#46A302] text-white'
                      : 'bg-rose-600 hover:bg-rose-500 border-rose-800 text-white'
                  }`}
                >
                  Continue
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between sm:justify-start gap-3">
                  {challenge.kind === 'sentence_builder' && sim.selectedTrayIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearTray}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
                    >
                      Clear tiles
                    </button>
                  ) : (
                    <span className="text-xs sm:text-sm text-slate-400">
                      {challenge.kind === 'match_pairs'
                        ? 'Tap a clue on the left, then its matching word on the right.'
                        : challenge.kind === 'sentence_builder'
                        ? 'Tap the word tiles to assemble the exact sentence.'
                        : 'Select the best option, then press Check.'}
                    </span>
                  )}
                </div>

                {challenge.kind !== 'match_pairs' && (
                  <button
                    type="button"
                    data-testid="sprint-check-btn"
                    disabled={!canCheck}
                    onClick={handleCheck}
                    className={`min-h-[48px] px-8 py-2.5 rounded-xl border-b-4 text-sm font-bold uppercase tracking-wide transition-colors ${
                      canCheck
                        ? 'bg-[#58CC02] hover:bg-[#61DA04] border-[#46A302] text-white cursor-pointer'
                        : 'bg-slate-800 border-slate-900 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Check
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      )}

      {/* Title Screen */}
      {sim.phase === 'title' && (
        <div
          data-testid="phrase-sprint-title"
          className="flex-1 flex flex-col items-center justify-center px-6 text-center bg-[#060B18]"
        >
          <div className="max-w-lg w-full space-y-6">
            <div className="flex flex-col items-center gap-3">
              <svg viewBox="0 0 120 72" className="w-28 h-16" aria-hidden="true">
                <rect x="14" y="14" width="42" height="22" rx="7" fill="#58CC02" />
                <rect x="64" y="14" width="42" height="22" rx="7" fill="#0284C7" />
                <rect x="26" y="42" width="68" height="20" rx="7" fill="#F59E0B" />
                <circle cx="35" cy="25" r="3" fill="#FFFFFF" />
                <circle cx="85" cy="25" r="3" fill="#FFFFFF" />
              </svg>

              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
                PHRASE SPRINT
              </h1>
              <p className="text-sm sm:text-base text-slate-300">
                8 rapid-fire Duolingo-style English challenges: match pairs, build Units 7–9
                sentences from word tiles, stack combo streaks, and unlock grammar tips.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="phrase-sprint-start"
                onClick={handleStart}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-[#58CC02] hover:bg-[#61DA04] border-b-4 border-[#46A302] text-white text-base font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Sprint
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
              Tap Tiles or Keys 1–4 · Enter Check / Continue · P Pause
            </p>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {sim.phase === 'paused' && (
        <div
          data-testid="phrase-sprint-pause"
          role="dialog"
          aria-modal="true"
          aria-label="Sprint paused"
          className="fixed inset-0 z-30 flex items-center justify-center px-4 bg-[#050914]/88"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0B1224] p-6 text-center space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
              <p className="text-xs text-slate-400 font-mono">
                Challenge {sim.roundIndex + 1}/{PHRASE_SPRINT_ROUNDS} · Score {sim.score}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full min-h-[44px] rounded-xl bg-[#58CC02] hover:bg-[#61DA04] border-b-4 border-[#46A302] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Sprint
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="w-full min-h-[44px] rounded-xl border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Exit to League
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lesson Complete / Out of Hearts Summary */}
      {sim.phase === 'gameover' && (
        <div
          data-testid="phrase-sprint-gameover"
          role="dialog"
          aria-modal="true"
          aria-label="Lesson sprint summary"
          className="fixed inset-0 z-30 flex items-center justify-center px-4 py-6 bg-[#050914]/90 overflow-y-auto"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0B1224] p-6 sm:p-7 text-center space-y-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#58CC02]">
                <Sparkles className="w-4 h-4" />
                {sim.hearts > 0 ? 'Lesson Complete!' : 'Out of Hearts'}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {sim.hearts > 0 ? 'Awesome English Sprint' : 'Keep Practising'}
              </h2>
              <p className="text-sm text-slate-300">
                {xpEarned > 0
                  ? `+${xpEarned} League XP added to your daily target.`
                  : 'Complete a challenge to earn League XP.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[11px] text-slate-400">Score</div>
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {sim.score}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[11px] text-slate-400">Accuracy</div>
                <div className="font-mono text-lg font-bold text-[#58CC02] tabular-nums">
                  {accuracyPct}%
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[11px] text-slate-400">Streak</div>
                <div className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                  {sim.maxStreak}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[11px] text-slate-400">Best</div>
                <div className="font-mono text-lg font-bold text-sky-300 tabular-nums">
                  {sim.bestScore}
                </div>
              </div>
            </div>

            {sim.mistakes.length > 0 && (
              <div className="text-left rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-2.5 max-h-48 overflow-y-auto">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  Review Missed Items ({sim.mistakes.length})
                </div>
                {sim.mistakes.map((m) => (
                  <div key={m.id} className="text-xs space-y-0.5 border-t border-slate-800 pt-2 first:border-t-0 first:pt-0">
                    <div className="text-slate-300 font-medium">{m.prompt}</div>
                    <div className="text-[#58CC02] font-bold">Answer: {m.expected}</div>
                    <div className="text-slate-400">{m.explanation}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="flex-1 min-h-[46px] rounded-xl bg-[#58CC02] hover:bg-[#61DA04] border-b-4 border-[#46A302] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Sprint Again
              </button>
              <button
                type="button"
                onClick={handleExit}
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
