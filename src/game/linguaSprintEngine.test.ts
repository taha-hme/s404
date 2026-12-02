import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MATCH_PAIRS_DECK,
  QUICK_PICK_DECK,
  SENTENCE_BUILDER_DECK,
  type QuickPickChallenge,
  type SentenceBuilderChallenge,
} from './linguaSprintCards.ts';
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
} from './linguaSprintEngine.ts';

test('phrase sprint decks cover Units 7-9 cleanly with valid answers', () => {
  const all = [...MATCH_PAIRS_DECK, ...SENTENCE_BUILDER_DECK, ...QUICK_PICK_DECK];
  const units = new Set(all.map((c) => c.unitId));
  assert.deepEqual([...units].sort(), ['unit-7', 'unit-8', 'unit-9']);
  for (const qp of QUICK_PICK_DECK) {
    assert.equal(qp.options.length, 4);
    assert.ok(qp.correctIndex >= 0 && qp.correctIndex <= 3);
  }
  for (const sb of SENTENCE_BUILDER_DECK) {
    assert.ok(sb.answerWords.length >= 5);
  }
});

test('match pairs round awards streak XP, resolves all 4 pairs, and clears round', () => {
  const state = startNewLinguaSprintRun(0, 1001);
  assert.equal(state.rounds.length, PHRASE_SPRINT_ROUNDS);
  const first = getCurrentLinguaChallenge(state);
  assert.equal(first?.kind, 'match_pairs');

  if (!first || first.kind !== 'match_pairs') return;

  // Intentional mismatch resets streak without crashing
  const p1 = first.pairs[0].id;
  const p2 = first.pairs[1].id;
  selectMatchTile(state, 'left', p1);
  const bad = selectMatchTile(state, 'right', p2);
  assert.equal(bad.mismatched, true);
  assert.equal(state.streak, 0);

  // Match all 4 pairs cleanly
  for (let i = 0; i < first.pairs.length; i += 1) {
    const pid = first.pairs[i].id;
    selectMatchTile(state, 'left', pid);
    const res = selectMatchTile(state, 'right', pid);
    assert.equal(res.matchedPair, true);
    if (i === first.pairs.length - 1) {
      assert.equal(res.roundCleared, true);
    }
  }

  assert.equal(state.correctCount, 1);
  assert.ok(state.feedback?.correct);
  assert.ok(state.score > 180);
});

test('sentence builder checks exact word sequence and quick pick deducts hearts on mistakes', () => {
  const state = startNewLinguaSprintRun(0, 2002);
  // Advance past match_pairs (round 0)
  const first = getCurrentLinguaChallenge(state);
  if (first && first.kind === 'match_pairs') {
    for (const pair of first.pairs) {
      selectMatchTile(state, 'left', pair.id);
      selectMatchTile(state, 'right', pair.id);
    }
    continueToNextRound(state);
  }

  // Round 1 is quick_pick -> deliberately pick wrong option
  const qp = getCurrentLinguaChallenge(state) as QuickPickChallenge;
  assert.equal(qp.kind, 'quick_pick');
  const wrongIdx = (qp.correctIndex + 1) % 4;
  selectQuickPickOption(state, wrongIdx);
  const resWrong = checkCurrentChallenge(state);
  assert.equal(resWrong.checked, true);
  assert.equal(resWrong.correct, false);
  assert.equal(state.hearts, PHRASE_SPRINT_MAX_HEARTS - 1);
  assert.equal(state.mistakes.length, 1);

  continueToNextRound(state);

  // Round 2 is sentence_builder -> place exact answer words in order
  const sb = getCurrentLinguaChallenge(state) as SentenceBuilderChallenge;
  assert.equal(sb.kind, 'sentence_builder');
  for (const expectedWord of sb.answerWords) {
    const token = state.wordBank.find(
      (t) => t.word === expectedWord && !state.selectedTrayIds.includes(t.id)
    );
    assert.ok(token);
    toggleSentenceWordToken(state, token.id);
  }
  const resRight = checkCurrentChallenge(state);
  assert.equal(resRight.checked, true);
  assert.equal(resRight.correct, true);
  assert.ok(state.feedback?.correct);
});

test('losing all hearts ends run cleanly and XP calculator scales up to 60', () => {
  const state = createLinguaSprintState({ phase: 'playing', seed: 3003 });
  state.hearts = 1;
  state.roundIndex = 1; // quick_pick
  const qp = getCurrentLinguaChallenge(state) as QuickPickChallenge;
  selectQuickPickOption(state, (qp.correctIndex + 1) % 4);
  const res = checkCurrentChallenge(state);
  assert.equal(res.outOfHearts, true);
  continueToNextRound(state);
  assert.equal(state.phase, 'gameover');

  assert.equal(computePhraseSprintXpReward(0, 0), 0);
  assert.equal(computePhraseSprintXpReward(100, 1), 8);
  assert.equal(computePhraseSprintXpReward(2500, 8), 60);
});
