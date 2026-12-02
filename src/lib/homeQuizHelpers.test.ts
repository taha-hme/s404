import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultLocalState, recordQuestionAttempt } from './localLeagueStore.ts';
import {
  buildHomeworkExportFilename,
  formatStudentAnswerDisplay,
  getAllQuestionPracticeItems,
  getAnswerDisplayForQuestion,
  getQuestionBackedPracticeItems,
  paginateItems,
  selectSoloQuizQuestions,
  shuffleItems,
} from './homeQuizHelpers.ts';

test('selectSoloQuizQuestions filters by unit and difficulty and respects count 5/10/15', () => {
  const u7Five = selectSoloQuizQuestions({
    unitId: 'unit-7',
    difficulty: 'all',
    count: 5,
  });
  assert.equal(u7Five.length, 5);
  assert.ok(u7Five.every((e) => e.question.unitId === 'unit-7' && !e.question.teacherReviewed));

  const u8HardTen = selectSoloQuizQuestions({
    unitId: 'unit-8',
    difficulty: 'Hard',
    count: 10,
  });
  assert.equal(u8HardTen.length, 10);
  assert.ok(u8HardTen.every((e) => e.question.unitId === 'unit-8' && e.question.difficulty === 'Hard'));

  const allFifteen = selectSoloQuizQuestions({
    unitId: 'all',
    difficulty: 'all',
    count: 15,
  });
  assert.equal(allFifteen.length, 15);
});

test('selectSoloQuizQuestions prioritizes unattempted questions before already-mastered ones', () => {
  const firstRun = selectSoloQuizQuestions({
    unitId: 'unit-9',
    difficulty: 'all',
    count: 5,
  });
  assert.equal(firstRun.length, 5);

  let state = createDefaultLocalState();
  for (const entry of firstRun) {
    const payload =
      entry.question.activityType === 'multiple_choice'
        ? String(entry.answerKey.correctOptionIndex ?? 0)
        : entry.question.activityType === 'true_false'
        ? String(Boolean(entry.answerKey.correctBoolean))
        : entry.question.activityType === 'sentence_completion'
        ? entry.answerKey.acceptedAnswers?.[0] ?? ''
        : JSON.stringify(entry.answerKey.matchingPairs ?? {});

    state = recordQuestionAttempt(state, {
      questionId: entry.question.id,
      answerPayload: payload,
    }).state;
  }

  const secondRun = selectSoloQuizQuestions({
    unitId: 'unit-9',
    difficulty: 'all',
    count: 5,
    questionAttempts: state.questionAttempts,
  });
  assert.equal(secondRun.length, 5);
  const firstIds = new Set(firstRun.map((e) => e.question.id));
  const overlap = secondRun.filter((e) => firstIds.has(e.question.id));
  assert.equal(overlap.length, 0);
});

test('selectSoloQuizQuestions with shuffle preserves priority while varying question selection', () => {
  const deterministicRng = (() => {
    let seed = 42;
    return () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  })();

  const shuffled = selectSoloQuizQuestions({
    unitId: 'all',
    difficulty: 'all',
    count: 10,
    shuffle: true,
    rng: deterministicRng,
  });
  assert.equal(shuffled.length, 10);
  assert.equal(new Set(shuffled.map((e) => e.question.id)).size, 10);

  let state = createDefaultLocalState();
  for (const entry of shuffled) {
    const payload =
      entry.question.activityType === 'multiple_choice'
        ? String(entry.answerKey.correctOptionIndex ?? 0)
        : entry.question.activityType === 'true_false'
        ? String(Boolean(entry.answerKey.correctBoolean))
        : entry.question.activityType === 'sentence_completion'
        ? entry.answerKey.acceptedAnswers?.[0] ?? ''
        : JSON.stringify(entry.answerKey.matchingPairs ?? {});
    state = recordQuestionAttempt(state, {
      questionId: entry.question.id,
      answerPayload: payload,
    }).state;
  }

  const nextShuffled = selectSoloQuizQuestions({
    unitId: 'all',
    difficulty: 'all',
    count: 10,
    questionAttempts: state.questionAttempts,
    shuffle: true,
    rng: deterministicRng,
  });
  const pickedIds = new Set(shuffled.map((e) => e.question.id));
  assert.ok(nextShuffled.every((e) => !pickedIds.has(e.question.id)));
});

test('getQuestionBackedPracticeItems provides balanced extra auto-gradable items across Units 7-9', () => {
  const items = getQuestionBackedPracticeItems(1);
  assert.equal(items.length, 15);
  assert.ok(items.some((i) => i.unitId === 'unit-7'));
  assert.ok(items.some((i) => i.unitId === 'unit-8'));
  assert.ok(items.some((i) => i.unitId === 'unit-9'));
  assert.ok(items.every((i) => !i.question.teacherReviewed));
});

test('getAllQuestionPracticeItems surfaces all 504 questions including open-ended writing', () => {
  const allItems = getAllQuestionPracticeItems();
  assert.equal(allItems.length, 504);
  assert.equal(allItems.filter((i) => i.unitId === 'unit-7').length, 168);
  assert.equal(allItems.filter((i) => i.unitId === 'unit-8').length, 168);
  assert.equal(allItems.filter((i) => i.unitId === 'unit-9').length, 168);
  assert.equal(allItems.filter((i) => i.category === 'writing').length, 120);

  const autoOnly = getAllQuestionPracticeItems({ includeTeacherReviewed: false });
  assert.equal(autoOnly.length, 384);
  assert.ok(autoOnly.every((i) => !i.question.teacherReviewed));
});

test('shuffleItems and paginateItems preserve elements and clamp page bounds cleanly', () => {
  const source = [1, 2, 3, 4, 5, 6, 7];
  const shuffled = shuffleItems(source, () => 0.25);
  assert.deepEqual(source, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(shuffled.length, source.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), source);

  const pageTwo = paginateItems(source, 2, 5);
  assert.deepEqual(pageTwo.items, [6, 7]);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.totalPages, 2);
  assert.equal(pageTwo.startIndex, 5);
  assert.equal(pageTwo.endIndex, 7);

  const clampedHigh = paginateItems(source, 99, 5);
  assert.equal(clampedHigh.page, 2);
  assert.deepEqual(clampedHigh.items, [6, 7]);

  const empty = paginateItems([], 3, 5);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.items.length, 0);
});

test('buildHomeworkExportFilename sanitizes student names cleanly', () => {
  const filename = buildHomeworkExportFilename('Sara Moradi!!', new Date(2026, 10, 27));
  assert.equal(filename, 's404-homework-sara-moradi-2026-11-27.json');
  assert.equal(
    buildHomeworkExportFilename('   ', new Date(2026, 10, 27)),
    's404-homework-student-2026-11-27.json'
  );
});

test('getAnswerDisplayForQuestion and formatStudentAnswerDisplay resolve readable answers', () => {
  assert.ok(getAnswerDisplayForQuestion('q-u7-grammar-1').length > 0);
  assert.equal(getAnswerDisplayForQuestion('q-u7-fact-1'), 'False');
  assert.match(formatStudentAnswerDisplay('q-u7-grammar-1', '1'), /^B\. /);
  assert.equal(formatStudentAnswerDisplay('q-u7-fact-1', 'false'), 'False');
  assert.equal(formatStudentAnswerDisplay('q-u7-fact-1', ''), '(no answer)');
});
