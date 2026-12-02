import {
  MATCH_PAIRS_DECK,
  QUICK_PICK_DECK,
  SENTENCE_BUILDER_DECK,
  type LinguaChallenge,
  type MatchPairsChallenge,
  type QuickPickChallenge,
  type SentenceBuilderChallenge,
} from './linguaSprintCards.ts';
import type { GamePhase } from './wordBlitzEngine.ts';

export const PHRASE_SPRINT_ROUNDS = 8;
export const PHRASE_SPRINT_MAX_HEARTS = 3;

export interface WordBankToken {
  id: string;
  word: string;
}

export interface MatchBoardItem {
  pairId: string;
  label: string;
  matched: boolean;
}

export interface RoundFeedback {
  correct: boolean;
  headline: string;
  explanation: string;
}

export interface MistakeReviewItem {
  id: string;
  unitLabel: string;
  prompt: string;
  expected: string;
  explanation: string;
}

export interface LinguaSprintState {
  phase: GamePhase;
  roundIndex: number;
  rounds: LinguaChallenge[];
  hearts: number;
  score: number;
  bestScore: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  mistakes: MistakeReviewItem[];
  feedback: RoundFeedback | null;
  xpAwardedForRun: boolean;
  rngState: number;

  // Match Pairs runtime state
  matchLeft: MatchBoardItem[];
  matchRight: MatchBoardItem[];
  selectedLeftPairId: string | null;
  selectedRightPairId: string | null;
  mismatchPairFlash: boolean;

  // Sentence Builder runtime state
  wordBank: WordBankToken[];
  selectedTrayIds: string[];

  // Quick Pick runtime state
  selectedOptionIndex: number | null;
}

function nextRng(seedHolder: { rngState: number }): number {
  let s = (seedHolder.rngState >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  seedHolder.rngState = s;
  return s / 0x100000000;
}

function shuffleWithSeed<T>(items: readonly T[], seedHolder: { rngState: number }): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRng(seedHolder) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildLessonRounds(seedHolder: { rngState: number }): LinguaChallenge[] {
  const pairs = shuffleWithSeed(MATCH_PAIRS_DECK, seedHolder);
  const builders = shuffleWithSeed(SENTENCE_BUILDER_DECK, seedHolder);
  const picks = shuffleWithSeed(QUICK_PICK_DECK, seedHolder);

  // Duolingo lesson pacing: Match Pairs -> Quick Pick -> Sentence Builder -> alternating
  const lesson: LinguaChallenge[] = [
    pairs[0],
    picks[0],
    builders[0],
    picks[1],
    pairs[1],
    builders[1],
    picks[2],
    builders[2],
  ];
  return lesson.slice(0, PHRASE_SPRINT_ROUNDS);
}

function setupRoundInteractiveState(state: LinguaSprintState): void {
  const challenge = state.rounds[state.roundIndex];
  state.feedback = null;
  state.selectedLeftPairId = null;
  state.selectedRightPairId = null;
  state.mismatchPairFlash = false;
  state.matchLeft = [];
  state.matchRight = [];
  state.wordBank = [];
  state.selectedTrayIds = [];
  state.selectedOptionIndex = null;

  if (!challenge) return;

  if (challenge.kind === 'match_pairs') {
    state.matchLeft = shuffleWithSeed(
      challenge.pairs.map((p) => ({ pairId: p.id, label: p.left, matched: false })),
      state
    );
    state.matchRight = shuffleWithSeed(
      challenge.pairs.map((p) => ({ pairId: p.id, label: p.right, matched: false })),
      state
    );
  } else if (challenge.kind === 'sentence_builder') {
    const allWords = [...challenge.answerWords, ...challenge.distractorWords].map((word, idx) => ({
      id: `tok-${state.roundIndex}-${idx}`,
      word,
    }));
    state.wordBank = shuffleWithSeed(allWords, state);
  }
}

export function createLinguaSprintState(options?: {
  phase?: GamePhase;
  bestScore?: number;
  seed?: number;
}): LinguaSprintState {
  const rngHolder = { rngState: (options?.seed ?? 919203) >>> 0 || 1 };
  const rounds = buildLessonRounds(rngHolder);

  const state: LinguaSprintState = {
    phase: options?.phase ?? 'title',
    roundIndex: 0,
    rounds,
    hearts: PHRASE_SPRINT_MAX_HEARTS,
    score: 0,
    bestScore: options?.bestScore ?? 0,
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    mistakes: [],
    feedback: null,
    xpAwardedForRun: false,
    rngState: rngHolder.rngState,
    matchLeft: [],
    matchRight: [],
    selectedLeftPairId: null,
    selectedRightPairId: null,
    mismatchPairFlash: false,
    wordBank: [],
    selectedTrayIds: [],
    selectedOptionIndex: null,
  };

  setupRoundInteractiveState(state);
  return state;
}

export function startNewLinguaSprintRun(
  prevBestScore: number,
  seed = Date.now()
): LinguaSprintState {
  return createLinguaSprintState({
    phase: 'playing',
    bestScore: prevBestScore,
    seed,
  });
}

export function computePhraseSprintXpReward(score: number, correctCount: number): number {
  if (score <= 0 || correctCount <= 0) return 0;
  return Math.max(8, Math.min(60, Math.floor(score / 22)));
}

export function getCurrentLinguaChallenge(state: LinguaSprintState): LinguaChallenge | null {
  return state.rounds[state.roundIndex] ?? null;
}

function recordMistake(
  state: LinguaSprintState,
  id: string,
  unitLabel: string,
  prompt: string,
  expected: string,
  explanation: string
): void {
  if (state.mistakes.some((m) => m.id === id)) return;
  state.mistakes.push({ id, unitLabel, prompt, expected, explanation });
}

function applyWrongOutcome(
  state: LinguaSprintState,
  challenge: LinguaChallenge,
  expectedText: string
): void {
  state.streak = 0;
  state.hearts = Math.max(0, state.hearts - 1);
  recordMistake(
    state,
    challenge.id,
    challenge.unitLabel,
    challenge.prompt,
    expectedText,
    challenge.explanation
  );
  state.feedback = {
    correct: false,
    headline: `Correct answer: ${expectedText}`,
    explanation: challenge.explanation,
  };
}

function applyCorrectOutcome(
  state: LinguaSprintState,
  challenge: LinguaChallenge,
  basePoints: number
): void {
  state.streak += 1;
  state.maxStreak = Math.max(state.maxStreak, state.streak);
  state.correctCount += 1;
  const mult = Math.min(4, 1 + Math.floor((state.streak - 1) / 2));
  const pts = basePoints * mult;
  state.score += pts;
  state.bestScore = Math.max(state.bestScore, state.score);
  state.feedback = {
    correct: true,
    headline: mult > 1 ? `Great streak! +${pts} (x${mult})` : `Nice job! +${pts}`,
    explanation: challenge.explanation,
  };
}

export function selectMatchTile(
  state: LinguaSprintState,
  side: 'left' | 'right',
  pairId: string
): { matchedPair: boolean; roundCleared: boolean; mismatched: boolean } {
  const challenge = getCurrentLinguaChallenge(state);
  if (
    state.phase !== 'playing' ||
    !challenge ||
    challenge.kind !== 'match_pairs' ||
    state.feedback !== null
  ) {
    return { matchedPair: false, roundCleared: false, mismatched: false };
  }

  const targetList = side === 'left' ? state.matchLeft : state.matchRight;
  const item = targetList.find((x) => x.pairId === pairId);
  if (!item || item.matched) {
    return { matchedPair: false, roundCleared: false, mismatched: false };
  }

  state.mismatchPairFlash = false;
  if (side === 'left') {
    state.selectedLeftPairId = state.selectedLeftPairId === pairId ? null : pairId;
  } else {
    state.selectedRightPairId = state.selectedRightPairId === pairId ? null : pairId;
  }

  if (state.selectedLeftPairId && state.selectedRightPairId) {
    if (state.selectedLeftPairId === state.selectedRightPairId) {
      const matchedId = state.selectedLeftPairId;
      for (const l of state.matchLeft) {
        if (l.pairId === matchedId) l.matched = true;
      }
      for (const r of state.matchRight) {
        if (r.pairId === matchedId) r.matched = true;
      }
      state.selectedLeftPairId = null;
      state.selectedRightPairId = null;
      state.streak += 1;
      state.maxStreak = Math.max(state.maxStreak, state.streak);
      const mult = Math.min(4, 1 + Math.floor((state.streak - 1) / 2));
      state.score += 35 * mult;
      state.bestScore = Math.max(state.bestScore, state.score);

      const allMatched = state.matchLeft.every((m) => m.matched);
      if (allMatched) {
        state.correctCount += 1;
        state.score += 60;
        state.bestScore = Math.max(state.bestScore, state.score);
        state.feedback = {
          correct: true,
          headline: `All 4 pairs cleared! +60 bonus`,
          explanation: (challenge as MatchPairsChallenge).explanation,
        };
      }
      return { matchedPair: true, roundCleared: allMatched, mismatched: false };
    } else {
      state.selectedLeftPairId = null;
      state.selectedRightPairId = null;
      state.streak = 0;
      state.mismatchPairFlash = true;
      return { matchedPair: false, roundCleared: false, mismatched: true };
    }
  }

  return { matchedPair: false, roundCleared: false, mismatched: false };
}

export function toggleSentenceWordToken(state: LinguaSprintState, tokenId: string): void {
  const challenge = getCurrentLinguaChallenge(state);
  if (
    state.phase !== 'playing' ||
    !challenge ||
    challenge.kind !== 'sentence_builder' ||
    state.feedback !== null
  ) {
    return;
  }
  const idx = state.selectedTrayIds.indexOf(tokenId);
  if (idx >= 0) {
    state.selectedTrayIds.splice(idx, 1);
  } else {
    state.selectedTrayIds.push(tokenId);
  }
}

export function selectQuickPickOption(state: LinguaSprintState, index: number): void {
  const challenge = getCurrentLinguaChallenge(state);
  if (
    state.phase !== 'playing' ||
    !challenge ||
    challenge.kind !== 'quick_pick' ||
    state.feedback !== null
  ) {
    return;
  }
  if (index >= 0 && index < challenge.options.length) {
    state.selectedOptionIndex = index;
  }
}

export function checkCurrentChallenge(state: LinguaSprintState): {
  checked: boolean;
  correct: boolean;
  outOfHearts: boolean;
} {
  const challenge = getCurrentLinguaChallenge(state);
  if (state.phase !== 'playing' || !challenge || state.feedback !== null) {
    return { checked: false, correct: false, outOfHearts: false };
  }

  if (challenge.kind === 'sentence_builder') {
    const sb = challenge as SentenceBuilderChallenge;
    if (state.selectedTrayIds.length === 0) {
      return { checked: false, correct: false, outOfHearts: false };
    }
    const builtWords = state.selectedTrayIds
      .map((id) => state.wordBank.find((t) => t.id === id)?.word ?? '')
      .filter(Boolean);
    const isCorrect =
      builtWords.length === sb.answerWords.length &&
      builtWords.every((w, i) => w === sb.answerWords[i]);

    if (isCorrect) {
      applyCorrectOutcome(state, sb, 120);
      return { checked: true, correct: true, outOfHearts: false };
    } else {
      applyWrongOutcome(state, sb, sb.answerWords.join(' '));
      return { checked: true, correct: false, outOfHearts: state.hearts <= 0 };
    }
  }

  if (challenge.kind === 'quick_pick') {
    const qp = challenge as QuickPickChallenge;
    if (state.selectedOptionIndex === null) {
      return { checked: false, correct: false, outOfHearts: false };
    }
    const isCorrect = state.selectedOptionIndex === qp.correctIndex;
    if (isCorrect) {
      applyCorrectOutcome(state, qp, 100);
      return { checked: true, correct: true, outOfHearts: false };
    } else {
      applyWrongOutcome(state, qp, qp.options[qp.correctIndex]);
      return { checked: true, correct: false, outOfHearts: state.hearts <= 0 };
    }
  }

  return { checked: false, correct: false, outOfHearts: false };
}

export function continueToNextRound(state: LinguaSprintState): void {
  if (state.phase !== 'playing' || !state.feedback) return;

  if (state.hearts <= 0 || state.roundIndex + 1 >= state.rounds.length) {
    state.phase = 'gameover';
    state.bestScore = Math.max(state.bestScore, state.score);
    return;
  }

  state.roundIndex += 1;
  setupRoundInteractiveState(state);
}
