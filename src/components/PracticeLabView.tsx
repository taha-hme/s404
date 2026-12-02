import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  LayoutList,
  Layers,
  RotateCcw,
  Save,
  Search,
  Send,
  Shuffle,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import { INITIAL_UNITS, SAMPLE_PRACTICE_EXERCISES } from '../data/seedContent';
import {
  getAllQuestionPracticeItems,
  paginateItems,
  shuffleItems,
  type QuestionBackedPracticeItem,
} from '../lib/homeQuizHelpers';
import { gradePracticeSelfCheck, gradeSubmission } from '../lib/leagueRules';
import type {
  LocalPracticeRecord,
  LocalQuestionAttemptSummary,
  LocalStudentState,
  UnitId,
} from '../lib/localLeagueStore';
import type { PracticeCategory, PracticeExercise, QuestionDifficulty } from '../types/league';

interface PracticeLabViewProps {
  state: LocalStudentState;
  initialUnitFilter?: UnitId | 'all';
  onCompletePracticeExercise: (
    exerciseId: string,
    response: string
  ) => { record: LocalPracticeRecord; xpEarnedDelta: number };
  onCompleteQuestionPractice: (
    questionId: string,
    answerPayload: string
  ) => {
    isCorrect: boolean;
    needsManualReview: boolean;
    xpEarnedDelta: number;
    correctAnswerDisplay: string;
    explanation: string;
  };
  onSaveWritingDraft: (itemId: string, draftText: string) => void;
}

const CATEGORIES: Array<{ id: 'all' | PracticeCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'sentence_completion', label: 'Sentence Completion' },
  { id: 'matching', label: 'Matching' },
  { id: 'reading', label: 'Reading' },
  { id: 'writing', label: 'Writing & Open-Ended' },
];

type StatusFilter = 'all' | 'unattempted' | 'needs_review' | 'mastered';
type ViewMode = 'focus' | 'paged';

const DIFFICULTIES: Array<{ id: 'all' | QuestionDifficulty; label: string }> = [
  { id: 'all', label: 'All Levels' },
  { id: 'Easy', label: 'Easy' },
  { id: 'Medium', label: 'Medium' },
  { id: 'Hard', label: 'Hard' },
];

type UnifiedPracticeCard =
  | {
      kind: 'exercise';
      id: string;
      unitId: UnitId;
      category: PracticeCategory;
      difficulty: QuestionDifficulty;
      searchText: string;
      exercise: PracticeExercise;
    }
  | {
      kind: 'question';
      id: string;
      unitId: UnitId;
      category: PracticeCategory;
      difficulty: QuestionDifficulty;
      searchText: string;
      item: QuestionBackedPracticeItem;
    };

function getCardStatus(
  card: UnifiedPracticeCard,
  state: LocalStudentState
): Exclude<StatusFilter, 'all'> {
  if (card.kind === 'exercise') {
    const ex = card.exercise;
    if (ex.requiresTeacherReview) {
      return state.writingResponses[ex.id] ? 'mastered' : 'unattempted';
    }
    const rec = state.practiceHistory[ex.id];
    if (!rec) return 'unattempted';
    return rec.selfCheckCorrect ? 'mastered' : 'needs_review';
  }

  const q = card.item.question;
  if (q.teacherReviewed) {
    return state.writingResponses[q.id] ? 'mastered' : 'unattempted';
  }
  const att = state.questionAttempts[q.id];
  if (!att) return 'unattempted';
  return att.everCorrect ? 'mastered' : 'needs_review';
}

export function PracticeLabView({
  state,
  initialUnitFilter = 'all',
  onCompletePracticeExercise,
  onCompleteQuestionPractice,
  onSaveWritingDraft,
}: PracticeLabViewProps) {
  const [unitFilter, setUnitFilter] = useState<UnitId | 'all'>(initialUnitFilter);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PracticeCategory>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuestionDifficulty>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filtersExpandedMobile, setFiltersExpandedMobile] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('focus');
  const [page, setPage] = useState<number>(1);
  const [isShuffled, setIsShuffled] = useState<boolean>(false);

  // Pre-hydrate writing drafts from local state
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({
    ...state.writingDrafts,
  }));
  const [matchingState, setMatchingState] = useState<Record<string, Record<string, string>>>({});
  const [hintsOpen, setHintsOpen] = useState<Record<string, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<
    Record<
      string,
      {
        checked: boolean;
        isCorrect: boolean;
        needsWritingNotebook: boolean;
        explanation: string;
        correctDisplay?: string;
        xpDelta?: number;
      }
    >
  >({});
  const [draftSavedNotice, setDraftSavedNotice] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setUnitFilter(initialUnitFilter);
    setPage(1);
  }, [initialUnitFilter]);

  useEffect(() => {
    setAnswers((prev) => {
      const merged = { ...prev };
      for (const [k, v] of Object.entries(state.writingDrafts)) {
        if (merged[k] === undefined) {
          merged[k] = v;
        }
      }
      return merged;
    });
  }, [state.writingDrafts]);

  const allQuestionItems = useMemo(
    () => getAllQuestionPracticeItems({ includeTeacherReviewed: true }),
    []
  );

  const allCards: UnifiedPracticeCard[] = useMemo(() => {
    const baseCards: UnifiedPracticeCard[] = SAMPLE_PRACTICE_EXERCISES.map((ex) => ({
      kind: 'exercise',
      id: ex.id,
      unitId: ex.unitId as UnitId,
      category: ex.category,
      difficulty: 'Medium',
      searchText: `${ex.title} ${ex.prompt} ${ex.passage ?? ''} ${ex.category}`.toLowerCase(),
      exercise: { ...ex, createdAt: null, updatedAt: null },
    }));

    const questionCards: UnifiedPracticeCard[] = allQuestionItems.map((item) => {
      const q = item.question;
      return {
        kind: 'question',
        id: q.id,
        unitId: item.unitId,
        category: item.category,
        difficulty: q.difficulty ?? 'Medium',
        searchText: `${item.title} ${q.prompt} ${q.context ?? ''} ${q.topicTag ?? ''} ${q.skillTag}`.toLowerCase(),
        item,
      };
    });

    return [...baseCards, ...questionCards];
  }, [allQuestionItems]);

  const defaultOrderIds = useMemo(() => allCards.map((c) => c.id), [allCards]);
  const [orderedIds, setOrderedIds] = useState<string[]>(() => defaultOrderIds);

  const cardById = useMemo(
    () => new Map<string, UnifiedPracticeCard>(allCards.map((card) => [card.id, card])),
    [allCards]
  );

  const orderedCards = useMemo(() => {
    const resolved: UnifiedPracticeCard[] = [];
    for (const id of orderedIds) {
      const found = cardById.get(id);
      if (found) resolved.push(found);
    }
    return resolved.length === allCards.length ? resolved : allCards;
  }, [orderedIds, cardById, allCards]);

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | PracticeCategory, number> = {
      all: 0,
      vocabulary: 0,
      grammar: 0,
      sentence_completion: 0,
      matching: 0,
      reading: 0,
      writing: 0,
    };
    const needle = searchQuery.trim().toLowerCase();
    for (const card of orderedCards) {
      if (unitFilter !== 'all' && card.unitId !== unitFilter) continue;
      if (difficultyFilter !== 'all' && card.difficulty !== difficultyFilter) continue;
      if (statusFilter !== 'all' && getCardStatus(card, state) !== statusFilter) continue;
      if (needle && !card.searchText.includes(needle)) continue;
      counts.all += 1;
      counts[card.category] += 1;
    }
    return counts;
  }, [orderedCards, unitFilter, difficultyFilter, statusFilter, searchQuery, state]);

  const filtered = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return orderedCards.filter((card) => {
      if (unitFilter !== 'all' && card.unitId !== unitFilter) return false;
      if (categoryFilter !== 'all' && card.category !== categoryFilter) return false;
      if (difficultyFilter !== 'all' && card.difficulty !== difficultyFilter) return false;
      if (statusFilter !== 'all' && getCardStatus(card, state) !== statusFilter) return false;
      if (needle && !card.searchText.includes(needle)) return false;
      return true;
    });
  }, [
    orderedCards,
    unitFilter,
    categoryFilter,
    difficultyFilter,
    statusFilter,
    searchQuery,
    state,
  ]);

  const pageSize = viewMode === 'focus' ? 1 : 5;
  const paginated = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  useEffect(() => {
    if (page !== paginated.page) {
      setPage(paginated.page);
    }
  }, [page, paginated.page]);

  const solvedInFilter = useMemo(
    () => filtered.filter((card) => getCardStatus(card, state) === 'mastered').length,
    [filtered, state]
  );

  const secondaryFilterCount =
    (difficultyFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const clearFeedbackFor = (id: string) => {
    setErrorMsg(null);
    setFeedbackMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleShuffleDeck = () => {
    setErrorMsg(null);
    setOrderedIds(shuffleItems(defaultOrderIds));
    setIsShuffled(true);
    setPage(1);
  };

  const handleResetOrder = () => {
    setErrorMsg(null);
    setOrderedIds(defaultOrderIds);
    setIsShuffled(false);
    setPage(1);
  };

  const handleJumpToNextUnattempted = () => {
    if (filtered.length === 0) return;
    const currentIdx = (paginated.page - 1) * pageSize;
    let targetIdx = filtered.findIndex(
      (card, idx) => idx > currentIdx && getCardStatus(card, state) !== 'mastered'
    );
    if (targetIdx === -1) {
      targetIdx = filtered.findIndex((card) => getCardStatus(card, state) !== 'mastered');
    }
    if (targetIdx !== -1) {
      const targetPage = Math.floor(targetIdx / pageSize) + 1;
      setPage(targetPage);
      setErrorMsg(null);
    }
  };

  const handleResetFilters = () => {
    setUnitFilter('all');
    setCategoryFilter('all');
    setDifficultyFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    setPage(1);
    setErrorMsg(null);
  };

  const handleCheckExercise = (ex: PracticeExercise) => {
    setErrorMsg(null);
    let response = answers[ex.id] ?? '';
    if (ex.category === 'matching') {
      const left = ex.matchingLeft ?? [];
      const map = matchingState[ex.id] ?? {};
      if (left.some((l) => !map[l])) {
        setErrorMsg('Match every term before checking your answer.');
        return;
      }
      response = JSON.stringify(map);
    }
    if (!response.trim()) {
      setErrorMsg('Enter or choose an answer before checking.');
      return;
    }

    try {
      const { record, xpEarnedDelta } = onCompletePracticeExercise(ex.id, response);
      const checked = gradePracticeSelfCheck(ex, response);
      setFeedbackMap((prev) => ({
        ...prev,
        [ex.id]: {
          checked: true,
          isCorrect: record.selfCheckCorrect,
          needsWritingNotebook: checked.needsTeacherReview,
          explanation: ex.explanation,
          correctDisplay: ex.correctAnswer,
          xpDelta: xpEarnedDelta,
        },
      }));
      setDraftSavedNotice((prev) => ({ ...prev, [ex.id]: false }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save practice attempt.');
    }
  };

  const handleCheckQuestionDrill = (item: QuestionBackedPracticeItem) => {
    setErrorMsg(null);
    const q = item.question;
    let payload = answers[q.id] ?? '';
    if (q.activityType === 'vocab_matching') {
      const left = q.matchingLeft ?? [];
      const map = matchingState[q.id] ?? {};
      if (left.some((l) => !map[l])) {
        setErrorMsg('Match every term before checking your answer.');
        return;
      }
      payload = JSON.stringify(map);
    }
    if (payload === '' || !payload.trim()) {
      setErrorMsg('Choose or enter an answer before checking.');
      return;
    }

    try {
      const res = onCompleteQuestionPractice(q.id, payload);
      setFeedbackMap((prev) => ({
        ...prev,
        [q.id]: {
          checked: true,
          isCorrect: res.isCorrect,
          needsWritingNotebook: res.needsManualReview,
          explanation: res.explanation || item.answerKey.explanation,
          correctDisplay: res.correctAnswerDisplay,
          xpDelta: res.xpEarnedDelta,
        },
      }));
      if (res.needsManualReview) {
        setDraftSavedNotice((prev) => ({ ...prev, [q.id]: false }));
      }
    } catch (err) {
      const graded = gradeSubmission(q, item.answerKey, payload);
      setFeedbackMap((prev) => ({
        ...prev,
        [q.id]: {
          checked: true,
          isCorrect: graded.isCorrect,
          needsWritingNotebook: graded.needsManualReview,
          explanation: item.answerKey.explanation,
          correctDisplay: graded.correctAnswerDisplay,
        },
      }));
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save practice attempt.');
    }
  };

  const handleSaveDraft = (id: string) => {
    const text = answers[id] ?? '';
    onSaveWritingDraft(id, text);
    setDraftSavedNotice((prev) => ({ ...prev, [id]: true }));
  };

  const hasActiveFilters =
    unitFilter !== 'all' ||
    categoryFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Bank Summary + Deck Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Practice Lab
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            All{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {allQuestionItems.length} questions
            </span>{' '}
            and {SAMPLE_PRACTICE_EXERCISES.length} guided labs ({allCards.length} total items) with
            instant hints and explanations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleShuffleDeck}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            {isShuffled ? 'Shuffle Again' : 'Shuffle Questions'}
          </button>

          {isShuffled && (
            <button
              type="button"
              onClick={handleResetOrder}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Default Order
            </button>
          )}

          <div
            role="group"
            aria-label="Practice view layout"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => {
                setViewMode('focus');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                viewMode === 'focus'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />1 at a time
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('paged');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                viewMode === 'paged'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />5 per page
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setCategoryFilter(cat.id);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              categoryFilter === cat.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>{cat.label}</span>
            <span className="font-mono text-[11px] opacity-70">{categoryCounts[cat.id]}</span>
          </button>
        ))}
      </div>

      {/* Unit, Search & Filter Controls */}
      <div className="space-y-2">
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-7 sm:col-span-5 lg:col-span-3">
            <label htmlFor="practice-unit-filter" className="sr-only">
              Filter by Unit
            </label>
            <select
              id="practice-unit-filter"
              value={unitFilter}
              onChange={(e) => {
                setUnitFilter(e.target.value as UnitId | 'all');
                setPage(1);
              }}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs sm:text-sm"
            >
              <option value="all">All Units (7–9)</option>
              {INITIAL_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit {u.number}: {u.title}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-5 lg:hidden flex justify-end">
            <button
              type="button"
              onClick={() => setFiltersExpandedMobile((v) => !v)}
              aria-expanded={filtersExpandedMobile}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{secondaryFilterCount > 0 ? ` (${secondaryFilterCount})` : ''}</span>
            </button>
          </div>

          <div
            className={`${
              filtersExpandedMobile ? 'col-span-6' : 'hidden'
            } lg:block lg:col-span-3`}
          >
            <label htmlFor="practice-difficulty-filter" className="sr-only">
              Filter by Difficulty
            </label>
            <select
              id="practice-difficulty-filter"
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value as 'all' | QuestionDifficulty);
                setPage(1);
              }}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs sm:text-sm"
            >
              {DIFFICULTIES.map((diff) => (
                <option key={diff.id} value={diff.id}>
                  {diff.label}
                </option>
              ))}
            </select>
          </div>

          <div
            className={`${
              filtersExpandedMobile ? 'col-span-6' : 'hidden'
            } lg:block lg:col-span-3`}
          >
            <label htmlFor="practice-status-filter" className="sr-only">
              Filter by Completion Status
            </label>
            <select
              id="practice-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setPage(1);
              }}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs sm:text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="unattempted">Unattempted</option>
              <option value="needs_review">Needs Review</option>
              <option value="mastered">Completed</option>
            </select>
          </div>

          <div className="relative col-span-12 sm:col-span-7 lg:col-span-3">
            <label htmlFor="practice-search-input" className="sr-only">
              Search questions and topics
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="practice-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search prompts or topics..."
              className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Deck Status + Pagination Bar */}
      {filtered.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-2">
              <span className="font-semibold font-mono tabular-nums">
                {viewMode === 'focus'
                  ? `Item ${paginated.endIndex} of ${paginated.totalItems}`
                  : `Showing ${paginated.startIndex + 1}–${paginated.endIndex} of ${paginated.totalItems}`}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {solvedInFilter}/{filtered.length} completed
              </span>
              {isShuffled && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    Shuffled
                  </span>
                </>
              )}
            </div>
            <div className="w-full sm:w-64 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{
                  width: `${
                    filtered.length > 0 ? Math.round((solvedInFilter / filtered.length) * 100) : 0
                  }%`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {solvedInFilter < filtered.length && (
              <button
                type="button"
                onClick={handleJumpToNextUnattempted}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
              >
                Next Unanswered
              </button>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={paginated.page <= 1}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Prev
              </button>

              <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 px-1 whitespace-nowrap">
                {paginated.page} / {paginated.totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                disabled={paginated.page >= paginated.totalPages}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold inline-flex items-center gap-1"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No practice items match your current filter combination.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[38px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {paginated.items.map((card) => {
            const unit = INITIAL_UNITS.find((u) => u.id === card.unitId);

            if (card.kind === 'exercise') {
              const ex = card.exercise;
              const savedProg: LocalPracticeRecord | undefined = state.practiceHistory[ex.id];
              const savedWriting = state.writingResponses[ex.id];
              const fb = feedbackMap[ex.id];

              return (
                <article
                  key={ex.id}
                  className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                      <span className="font-medium text-blue-600 dark:text-blue-400">
                        {unit ? `Unit ${unit.number}` : ex.unitId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{ex.category.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ex.requiresTeacherReview
                          ? 'Writing notebook (saved locally)'
                          : `Self-check (+${ex.suggestedXp} XP)`}
                      </span>
                    </div>

                    {(savedProg || savedWriting) && (
                      <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                        {ex.requiresTeacherReview
                          ? 'Saved in Writing Notebook'
                          : savedProg?.selfCheckCorrect
                          ? `Completed (+${savedProg.xpAwarded} XP)`
                          : 'Practiced'}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {ex.title}
                  </h3>

                  {ex.passage && (
                    <blockquote className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {ex.passage}
                    </blockquote>
                  )}

                  <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200">
                    {ex.prompt}
                  </p>

                  {ex.options && ex.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ex.options.map((opt, idx) => {
                        const active = answers[ex.id] === opt;
                        const letter = String.fromCharCode(65 + idx);
                        const isCorrectOpt = fb?.checked && opt === ex.correctAnswer;
                        const isWrongSelected = fb?.checked && active && !fb.isCorrect;

                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setAnswers((prev) => ({ ...prev, [ex.id]: opt }));
                              clearFeedbackFor(ex.id);
                            }}
                            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-left text-sm transition-colors flex items-center gap-3 ${
                              isCorrectOpt
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-medium'
                                : isWrongSelected
                                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 font-medium'
                                : active
                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 font-medium'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center font-mono text-xs font-semibold ${
                                isCorrectOpt
                                  ? 'bg-emerald-600 text-white'
                                  : isWrongSelected
                                  ? 'bg-amber-600 text-white'
                                  : active
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {letter}
                            </span>
                            <span className="flex-1">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {ex.category === 'sentence_completion' && (
                    <input
                      type="text"
                      aria-label={`Answer for ${ex.title}`}
                      value={answers[ex.id] ?? ''}
                      onChange={(e) => {
                        setAnswers((prev) => ({ ...prev, [ex.id]: e.target.value }));
                        clearFeedbackFor(ex.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCheckExercise(ex);
                        }
                      }}
                      placeholder="Type the missing words and press Enter..."
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  )}

                  {ex.category === 'matching' && (
                    <div className="space-y-2.5">
                      {(ex.matchingLeft ?? []).map((left) => (
                        <div
                          key={left}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                        >
                          <span className="text-sm font-medium">{left}</span>
                          <select
                            aria-label={`Match for ${left}`}
                            value={matchingState[ex.id]?.[left] ?? ''}
                            onChange={(e) => {
                              setMatchingState((prev) => ({
                                ...prev,
                                [ex.id]: {
                                  ...(prev[ex.id] ?? {}),
                                  [left]: e.target.value,
                                },
                              }));
                              clearFeedbackFor(ex.id);
                            }}
                            className="sm:w-64 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                          >
                            <option value="">Choose match...</option>
                            {(ex.matchingRight ?? []).map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {ex.category === 'writing' && (
                    <div className="space-y-2">
                      <textarea
                        rows={5}
                        aria-label={`Writing response for ${ex.title}`}
                        value={
                          answers[ex.id] ??
                          state.writingDrafts[ex.id] ??
                          savedWriting?.response ??
                          ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setAnswers((prev) => ({ ...prev, [ex.id]: val }));
                          setDraftSavedNotice((prev) => ({ ...prev, [ex.id]: false }));
                          clearFeedbackFor(ex.id);
                        }}
                        placeholder="Write your response here. Save a draft anytime or save to your Writing Notebook..."
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {draftSavedNotice[ex.id] && (
                        <div className="text-xs text-emerald-600 dark:text-emerald-400">
                          Draft saved in this browser.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setHintsOpen((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      <HelpCircle className="w-4 h-4" />
                      {hintsOpen[ex.id] ? 'Hide hint' : 'Show hint'}
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {ex.requiresTeacherReview && (
                        <button
                          type="button"
                          onClick={() => handleSaveDraft(ex.id)}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save Draft
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCheckExercise(ex)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {ex.requiresTeacherReview ? 'Save Writing Response' : 'Check Answer'}
                      </button>
                    </div>
                  </div>

                  {hintsOpen[ex.id] && (
                    <div className="p-3.5 rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/70 dark:bg-violet-950/30 text-sm text-slate-700 dark:text-slate-200">
                      <span className="font-semibold text-violet-700 dark:text-violet-300">
                        Hint:{' '}
                      </span>
                      {ex.hint}
                    </div>
                  )}

                  {fb?.checked && (
                    <div
                      className={`p-4 rounded-xl border space-y-2 text-sm ${
                        fb.needsWritingNotebook
                          ? 'border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-slate-800 dark:text-slate-200'
                          : fb.isCorrect
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-2">
                        {fb.needsWritingNotebook ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            Saved to your Writing Notebook
                          </>
                        ) : fb.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            Correct!
                            {fb.xpDelta && fb.xpDelta > 0
                              ? ` +${fb.xpDelta} XP`
                              : ' Already completed'}
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            Not quite — review the explanation below
                          </>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm opacity-90">{fb.explanation}</p>
                      {viewMode === 'focus' && paginated.page < paginated.totalPages && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPage((p) => Math.min(paginated.totalPages, p + 1))
                            }
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            Next Question
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            }

            // Question-bank item (supports all seeded questions)
            const item = card.item;
            const q = item.question;
            const attempt: LocalQuestionAttemptSummary | undefined = state.questionAttempts[q.id];
            const savedWriting = state.writingResponses[q.id];
            const fb = feedbackMap[q.id];
            const isWritingQuestion =
              q.teacherReviewed ||
              q.activityType === 'open_ended' ||
              q.activityType === 'speaking_writing';
            const correctIdx = item.answerKey.correctOptionIndex;

            return (
              <article
                key={q.id}
                className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                    <span className="font-medium text-blue-600 dark:text-blue-400">
                      {unit ? `Unit ${unit.number}` : q.unitId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isWritingQuestion
                        ? `${q.difficulty ?? 'Medium'} · Writing Notebook`
                        : `${q.difficulty ?? 'Medium'} · ${q.points} XP`}
                    </span>
                  </div>

                  {(savedWriting || attempt) && (
                    <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                      {isWritingQuestion && savedWriting
                        ? 'Saved in Writing Notebook'
                        : attempt?.everCorrect
                        ? `Mastered (+${attempt.xpAwarded} XP)`
                        : attempt
                        ? `Attempted (${attempt.attemptCount}x)`
                        : ''}
                    </span>
                  )}
                </div>

                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>

                {q.context && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{q.context}</p>
                )}

                <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 whitespace-pre-line">
                  {q.prompt}
                </p>

                {q.activityType === 'multiple_choice' && (q.options?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(q.options ?? []).map((opt, idx) => {
                      const idxStr = String(idx);
                      const active = answers[q.id] === idxStr;
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrectOpt = fb?.checked && correctIdx === idx;
                      const isWrongSelected = fb?.checked && active && !fb.isCorrect;

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setAnswers((prev) => ({ ...prev, [q.id]: idxStr }));
                            clearFeedbackFor(q.id);
                          }}
                          className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-left text-sm transition-colors flex items-center gap-3 ${
                            isCorrectOpt
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-medium'
                              : isWrongSelected
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 font-medium'
                              : active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 font-medium'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center font-mono text-xs font-semibold ${
                              isCorrectOpt
                                ? 'bg-emerald-600 text-white'
                                : isWrongSelected
                                ? 'bg-amber-600 text-white'
                                : active
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.activityType === 'true_false' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { label: 'True', val: 'true' },
                      { label: 'False', val: 'false' },
                    ].map((opt) => {
                      const active = answers[q.id] === opt.val;
                      const expectedBoolStr = item.answerKey.correctBoolean ? 'true' : 'false';
                      const isCorrectOpt = fb?.checked && opt.val === expectedBoolStr;
                      const isWrongSelected = fb?.checked && active && !fb.isCorrect;

                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setAnswers((prev) => ({ ...prev, [q.id]: opt.val }));
                            clearFeedbackFor(q.id);
                          }}
                          className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                            isCorrectOpt
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                              : isWrongSelected
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100'
                              : active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.activityType === 'sentence_completion' && (
                  <input
                    type="text"
                    aria-label={`Answer for ${item.title}`}
                    value={answers[q.id] ?? ''}
                    onChange={(e) => {
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                      clearFeedbackFor(q.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCheckQuestionDrill(item);
                      }
                    }}
                    placeholder="Type the missing phrase and press Enter..."
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                )}

                {q.activityType === 'vocab_matching' && (
                  <div className="space-y-2.5">
                    {(q.matchingLeft ?? []).map((left) => (
                      <div
                        key={left}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                      >
                        <span className="text-sm font-medium">{left}</span>
                        <select
                          aria-label={`Match for ${left}`}
                          value={matchingState[q.id]?.[left] ?? ''}
                          onChange={(e) => {
                            setMatchingState((prev) => ({
                              ...prev,
                              [q.id]: {
                                ...(prev[q.id] ?? {}),
                                [left]: e.target.value,
                              },
                            }));
                            clearFeedbackFor(q.id);
                          }}
                          className="sm:w-64 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                        >
                          <option value="">Choose match...</option>
                          {(q.matchingRight ?? []).map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}

                {isWritingQuestion && (
                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      aria-label={`Writing response for ${item.title}`}
                      value={
                        answers[q.id] ??
                        state.writingDrafts[q.id] ??
                        savedWriting?.response ??
                        ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setAnswers((prev) => ({ ...prev, [q.id]: val }));
                        setDraftSavedNotice((prev) => ({ ...prev, [q.id]: false }));
                        clearFeedbackFor(q.id);
                      }}
                      placeholder="Write your response here. Save a draft anytime or save to your Writing Notebook..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {draftSavedNotice[q.id] && (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400">
                        Draft saved in this browser.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {q.hint ? (
                    <button
                      type="button"
                      onClick={() =>
                        setHintsOpen((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      <HelpCircle className="w-4 h-4" />
                      {hintsOpen[q.id] ? 'Hide hint' : 'Show hint'}
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {isWritingQuestion && (
                      <button
                        type="button"
                        onClick={() => handleSaveDraft(q.id)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Draft
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCheckQuestionDrill(item)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isWritingQuestion ? 'Save Writing Response' : 'Check Answer'}
                    </button>
                  </div>
                </div>

                {hintsOpen[q.id] && q.hint && (
                  <div className="p-3.5 rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/70 dark:bg-violet-950/30 text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-semibold text-violet-700 dark:text-violet-300">
                      Hint:{' '}
                    </span>
                    {q.hint}
                  </div>
                )}

                {fb?.checked && (
                  <div
                    className={`p-4 rounded-xl border space-y-2 text-sm ${
                      fb.needsWritingNotebook
                        ? 'border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-slate-800 dark:text-slate-200'
                        : fb.isCorrect
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                        : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-2">
                      {fb.needsWritingNotebook ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          Saved to your Writing Notebook
                        </>
                      ) : fb.isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          Correct!
                          {fb.xpDelta && fb.xpDelta > 0
                            ? ` +${fb.xpDelta} XP`
                            : ' Already completed'}
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          Not quite — answer: {fb.correctDisplay}
                        </>
                      )}
                    </div>
                    {fb.explanation && (
                      <p className="text-xs sm:text-sm opacity-90">{fb.explanation}</p>
                    )}
                    {viewMode === 'focus' && paginated.page < paginated.totalPages && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPage((p) => Math.min(paginated.totalPages, p + 1))
                          }
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          Next Question
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination Bar */}
      {filtered.length > 0 && paginated.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={paginated.page <= 1}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            Page {paginated.page} of {paginated.totalPages} ({paginated.totalItems} items)
          </span>

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
            disabled={paginated.page >= paginated.totalPages}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
