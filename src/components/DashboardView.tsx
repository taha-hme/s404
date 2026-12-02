import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Gamepad2,
  Pencil,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Wind,
  X,
} from 'lucide-react';
import { ALL_SEEDED_QUESTIONS } from '../data/questionBank';
import { INITIAL_UNITS } from '../data/seedContent';
import { formatShortDate } from '../lib/homeQuizHelpers';
import {
  computeActivityStreak,
  computeDailyXpGoalProgress,
  DAILY_XP_GOAL_OPTIONS,
  getStudentProgressSummary,
  type LocalLoadStatus,
  type LocalStudentState,
  type UnitId,
} from '../lib/localLeagueStore';
import type { NavTab } from './AppShell';

interface DashboardViewProps {
  state: LocalStudentState;
  loadStatus: LocalLoadStatus;
  storageNotice: string | null;
  onUpdateName: (name: string) => void;
  onUpdateDailyXpGoal?: (goal: number) => void;
  onNavigate: (tab: NavTab) => void;
  onLaunchGame?: (game: 'word-blitz' | 'sky-dash' | 'lingua-sprint') => void;
  onStartUnitQuiz: (unitId: UnitId) => void;
  onStartUnitPractice: (unitId: UnitId) => void;
  onOpenMistakeReview: () => void;
  onClearCorruptedStorage?: () => void;
}

export function DashboardView({
  state,
  loadStatus,
  storageNotice,
  onUpdateName,
  onUpdateDailyXpGoal,
  onNavigate,
  onLaunchGame,
  onStartUnitQuiz,
  onStartUnitPractice,
  onOpenMistakeReview,
  onClearCorruptedStorage,
}: DashboardViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.studentName);

  const summary = getStudentProgressSummary(state);
  const streak = computeActivityStreak({
    quizHistory: state.quizHistory,
    practiceHistory: state.practiceHistory,
  });
  const dailyGoal = computeDailyXpGoalProgress(state);
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyGoal.percent / 100);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateName(nameDraft);
    setEditingName(false);
  };

  return (
    <div className="space-y-8">
      {/* Storage warning if localStorage had an issue */}
      {storageNotice && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{storageNotice}</span>
          </div>
          {(loadStatus === 'corrupted' || loadStatus === 'invalid_version') && onClearCorruptedStorage && (
            <button
              type="button"
              onClick={onClearCorruptedStorage}
              className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            >
              Reset saved data
            </button>
          )}
        </div>
      )}

      {/* Primary Welcome & Action Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 sm:p-8 flex flex-col gap-5">
        <div className="space-y-2.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            S404 — The English League · Units 7–9
          </div>

          {editingName ? (
            <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2">
              <label htmlFor="student-display-name" className="sr-only">
                Student display name
              </label>
              <input
                id="student-display-name"
                type="text"
                maxLength={64}
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Enter your name"
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-base font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Save name
              </button>
              <button
                type="button"
                onClick={() => {
                  setNameDraft(state.studentName);
                  setEditingName(false);
                }}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome back, {summary.studentName}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setNameDraft(state.studentName);
                  setEditingName(true);
                }}
                aria-label="Edit student name"
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Pencil className="w-3 h-3" />
                Edit name
              </button>
            </div>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Build mastery across Upper-Intermediate Units 7–9 with quick timed quizzes,{' '}
            {ALL_SEEDED_QUESTIONS.length} interactive practice exercises, and targeted mistake
            review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Gamepad2 className="w-4 h-4" />
            Start Solo Quiz
          </button>

          <button
            type="button"
            data-testid="dashboard-play-arcade"
            onClick={() => (onLaunchGame ? onLaunchGame('word-blitz') : onNavigate('arcade'))}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-sky-300 dark:border-sky-700/80 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-800 dark:text-sky-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Rocket className="w-4 h-4" />
            Word Blitz
          </button>

          <button
            type="button"
            data-testid="dashboard-play-skydash"
            onClick={() => (onLaunchGame ? onLaunchGame('sky-dash') : onNavigate('arcade'))}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wind className="w-4 h-4" />
            Sky Dash
          </button>

          <button
            type="button"
            data-testid="dashboard-play-phrase-sprint"
            onClick={() => (onLaunchGame ? onLaunchGame('lingua-sprint') : onNavigate('arcade'))}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#58CC02] hover:bg-[#61DA04] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shadow-sm cursor-pointer"
          >
            <Flame className="w-4 h-4" />
            Phrase Sprint
          </button>

          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            Open Practice Lab
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Study Arcade Quick-Launch (All 3 Mini-Games Visible on Home) */}
      <section
        data-testid="dashboard-arcade-strip"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-sky-500" />
              Study Arcade · 3 Mini-Games
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Practice Units 7–9 vocabulary &amp; grammar with quick 2D arcade drills and Duolingo-style challenges.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('arcade')}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Open full Arcade
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={() => (onLaunchGame ? onLaunchGame('lingua-sprint') : onNavigate('arcade'))}
            className="p-4 rounded-xl border-2 border-[#58CC02]/50 bg-emerald-50/60 dark:bg-emerald-950/25 hover:border-[#58CC02] text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#58CC02]" />
                Phrase Sprint
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#46A302] dark:text-[#78E828]">
                New
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Duolingo-style rounds: match word pairs, build sentences from tiles, and stack streak XP.
            </p>
          </button>

          <button
            type="button"
            onClick={() => (onLaunchGame ? onLaunchGame('sky-dash') : onNavigate('arcade'))}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-amber-400 text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="font-display font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Wind className="w-4 h-4 text-amber-500" />
              Sky Dash
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Jump for the upper gate or glide low to complete each sentence card on the fly.
            </p>
          </button>

          <button
            type="button"
            onClick={() => (onLaunchGame ? onLaunchGame('word-blitz') : onNavigate('arcade'))}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-sky-400 text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="font-display font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-sky-500" />
              Word Blitz
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Read the white clue card and shoot or collect the matching word capsule in 2D space.
            </p>
          </button>
        </div>
      </section>

      {/* Personal KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total XP</div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.xp}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {summary.nextRank ? `${summary.xpToNextRank} XP to ${summary.nextRank}` : 'Top rank reached'}
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Current Rank</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {summary.rankTitle}
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
            <div
              className="h-full rounded-full bg-violet-600 transition-all duration-300"
              style={{ width: `${summary.rankProgressPercent}%` }}
            />
          </div>
        </div>

        <div
          data-testid="dashboard-streak-card"
          className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-2"
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Daily Streak
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              Best {streak.bestStreak}d
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="streak-count"
              className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white"
            >
              {streak.currentStreak}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {streak.currentStreak === 1 ? 'day' : 'days'}
            </span>
            <Flame
              className={`w-4 h-4 self-center ml-0.5 ${
                streak.currentStreak > 0
                  ? streak.activeToday
                    ? 'text-violet-500'
                    : 'text-amber-500'
                  : 'text-slate-400 dark:text-slate-600'
              }`}
            />
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            {streak.currentStreak === 0
              ? streak.bestStreak > 0
                ? 'Start a new streak today'
                : 'Finish a quiz or practice'
              : streak.activeToday
              ? 'Active today'
              : 'Complete 1 activity today'}
          </div>

          <div
            className="grid grid-cols-7 gap-1 pt-0.5"
            aria-label="Last 7 days of quiz and practice activity"
          >
            {streak.recentDays.map((day) => {
              const summaryTitle = day.active
                ? `${day.fullLabel}: ${day.quizCount} quiz${day.quizCount === 1 ? '' : 'zes'}, ${day.practiceCount} practice`
                : `${day.fullLabel}: No activity`;
              return (
                <div
                  key={day.dateKey}
                  title={summaryTitle}
                  aria-label={summaryTitle}
                  data-active={day.active ? 'true' : 'false'}
                  className={`h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-semibold transition-colors ${
                    day.active
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                  } ${
                    day.isToday
                      ? 'ring-1 ring-offset-1 ring-blue-500 dark:ring-offset-[#0F172A]'
                      : ''
                  }`}
                >
                  {day.label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Accuracy</div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white inline-flex items-center gap-2">
            {summary.accuracyPercent}%
            <Target className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.totalAnswered === 0
              ? 'Ready for round 1'
              : `${summary.correctCount} / ${summary.totalAnswered} answered`}
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Units Mastery + Recent Activity */}
        <div className="lg:col-span-7 space-y-6">
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Units 7–9 Study Plan
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Full progress
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {INITIAL_UNITS.map((u) => {
                const unitId = u.id as UnitId;
                const prog = summary.unitProgress[unitId] ?? 0;
                return (
                  <div key={u.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Unit {u.number}: {u.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {u.subtitle}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        {prog}% mastered
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${prog}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onStartUnitQuiz(unitId)}
                        className="min-h-[36px] text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-blue-600 hover:text-white transition-colors"
                      >
                        Quiz Unit {u.number}
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartUnitPractice(unitId)}
                        className="min-h-[36px] text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors"
                      >
                        Practice Unit {u.number}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Recent Activity
              </h3>
              {state.quizHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('progress')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View history
                </button>
              )}
            </div>

            {!state.lastActivity && state.quizHistory.length === 0 ? (
              <div className="py-2 text-sm text-slate-500 dark:text-slate-400">
                No study sessions yet. Try a quick 5-question Solo Quiz or open Practice Lab to
                start earning XP.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.lastActivity && (
                  <div className="pb-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-blue-600 dark:text-blue-400 font-medium capitalize">
                        Latest {state.lastActivity.kind}
                      </div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {state.lastActivity.title}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                      {formatShortDate(state.lastActivity.timestamp)}
                    </span>
                  </div>
                )}

                {state.quizHistory.slice(0, 3).map((q) => (
                  <div
                    key={q.quizId}
                    className="py-3 last:pb-0 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {q.gameTemplate} · {q.unitId === 'all' ? 'All Units' : q.unitId.toUpperCase()}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {q.correctCount} / {q.totalQuestions} correct · {formatShortDate(q.completedAt)}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      {q.score} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Daily XP Goal + Mistake Review + Badges */}
        <div className="lg:col-span-5 space-y-6">
          <section
            data-testid="daily-xp-goal-card"
            data-goal-met={dailyGoal.isGoalMet ? 'true' : 'false'}
            className={`p-6 rounded-2xl border transition-colors space-y-4 ${
              dailyGoal.isGoalMet
                ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                <Target
                  className={`w-4 h-4 ${
                    dailyGoal.isGoalMet
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-blue-600 dark:text-blue-400'
                  }`}
                />
                Daily XP Goal
              </h3>

              {onUpdateDailyXpGoal && (
                <div
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800"
                  role="group"
                  aria-label="Daily XP target options"
                >
                  {DAILY_XP_GOAL_OPTIONS.map((option) => {
                    const active = dailyGoal.targetXp === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateDailyXpGoal(option)}
                        className={`px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-5">
              <div
                className={`relative w-24 h-24 shrink-0 rounded-full ${
                  dailyGoal.isGoalMet ? 'ring-4 ring-emerald-500/15' : ''
                }`}
              >
                <svg
                  viewBox="0 0 96 96"
                  className="w-24 h-24 -rotate-90"
                  role="img"
                  aria-label={`Daily XP progress: ${dailyGoal.todayXp} of ${dailyGoal.targetXp} XP (${dailyGoal.percent}%)`}
                >
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    strokeWidth="8"
                    className="text-slate-200 dark:text-slate-800"
                    stroke="currentColor"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    stroke="currentColor"
                    className={`transition-all duration-500 ease-out ${
                      dailyGoal.isGoalMet
                        ? 'text-emerald-500 dark:text-emerald-400'
                        : 'text-blue-600 dark:text-blue-500'
                    }`}
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  {dailyGoal.isGoalMet ? (
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-0.5"
                    />
                  ) : null}
                  <span
                    data-testid="daily-xp-percent"
                    className={`font-mono text-sm font-bold tabular-nums leading-none ${
                      dailyGoal.isGoalMet
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {dailyGoal.percent}%
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-baseline gap-1.5">
                  <span
                    data-testid="daily-xp-earned"
                    className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white"
                  >
                    {dailyGoal.todayXp}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    / {dailyGoal.targetXp} XP today
                  </span>
                </div>

                {dailyGoal.isGoalMet ? (
                  <div
                    role="status"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-300/70 dark:border-emerald-700/70 text-emerald-800 dark:text-emerald-200 text-xs font-semibold"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Daily goal met!
                      {dailyGoal.bonusXp > 0 ? ` +${dailyGoal.bonusXp} bonus XP` : ''}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      {dailyGoal.remainingXp} XP
                    </span>{' '}
                    left to hit today&apos;s target.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-500" />
                Mistakes to Review
              </h3>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {summary.pendingMistakeCount} pending
              </span>
            </div>

            {summary.pendingMistakeCount === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                All caught up! Any missed quiz questions automatically appear here so you can retry
                them with explanations.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  You have{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {summary.pendingMistakeCount}
                  </span>{' '}
                  {summary.pendingMistakeCount === 1 ? 'question' : 'questions'} ready for quick
                  retry.
                </p>
                <button
                  type="button"
                  onClick={onOpenMistakeReview}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Review Missed Questions
                </button>
              </div>
            )}
          </section>

          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                <Award className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                Unlocked Badges
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {summary.unlockedBadgeCount} / 6 earned
              </button>
            </div>

            {state.unlockedBadges.length === 0 ? (
              <div className="py-2 text-sm text-slate-500 dark:text-slate-400">
                Complete quizzes, practice drills, or mistake reviews to unlock your first
                achievement badge.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.unlockedBadges.map((b) => (
                  <div key={b.badgeKey} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                    <Trophy className="w-4 h-4 text-violet-500 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {b.title}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{b.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
