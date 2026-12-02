import { useEffect, useState } from 'react';
import { AppShell, type NavTab } from './components/AppShell';
import { ArcadeHubView, type ArcadeGameId } from './components/ArcadeHubView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LinguaSprintGame } from './components/LinguaSprintGame';
import { MyProgressView } from './components/MyProgressView';
import { PracticeLabView } from './components/PracticeLabView';
import { SkyDashGame } from './components/SkyDashGame';
import { SoloQuizView } from './components/SoloQuizView';
import { WordBlitzGame } from './components/WordBlitzGame';
import {
  awardLocalXp,
  clearReviewedMistake,
  createDefaultLocalState,
  getBrowserLocalStorage,
  HOME_STORAGE_KEY,
  loadLocalState,
  recordCompletedQuiz,
  recordPracticeCompletion,
  recordQuestionAttempt,
  saveLocalState,
  saveWritingDraft,
  updateDailyXpGoal,
  updateStudentDisplayName,
  type LocalLoadStatus,
  type LocalStudentState,
  type UnitId,
} from './lib/localLeagueStore';

const THEME_STORAGE_KEY = 's404_theme';

function AppContent() {
  const [initialLoad] = useState(() => loadLocalState());
  const [localState, setLocalState] = useState<LocalStudentState>(initialLoad.state);
  const [loadStatus, setLoadStatus] = useState<LocalLoadStatus>(initialLoad.status);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialLoad.error ?? null);
  const [storageAvailable, setStorageAvailable] = useState<boolean>(
    initialLoad.status !== 'unavailable'
  );

  const [initialLaunch] = useState<{ game: ArcadeGameId | null; autoStart: boolean }>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const auto = params.get('autostart');
      const gameParam = params.get('game');
      if (auto === 'lingua-sprint' || (auto === '1' && gameParam === 'lingua-sprint')) {
        return { game: 'lingua-sprint', autoStart: true };
      }
      if (auto === 'sky-dash' || (auto === '1' && gameParam === 'sky-dash')) {
        return { game: 'sky-dash', autoStart: true };
      }
      if (auto === '1' || auto === 'word-blitz') {
        return { game: 'word-blitz', autoStart: true };
      }
      return { game: null, autoStart: false };
    } catch {
      return { game: null, autoStart: false };
    }
  });
  const [autoStartArcade, setAutoStartArcade] = useState<boolean>(initialLaunch.autoStart);
  const [activeArcadeGame, setActiveArcadeGame] = useState<ArcadeGameId | null>(initialLaunch.game);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [quizUnitFilter, setQuizUnitFilter] = useState<UnitId | 'all'>('all');
  const [practiceUnitFilter, setPracticeUnitFilter] = useState<UnitId | 'all'>('all');
  const [focusMistakesToken, setFocusMistakesToken] = useState<number>(0);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const commitState = (nextState: LocalStudentState) => {
    setLocalState(nextState);
    const saveRes = saveLocalState(nextState);
    if (!saveRes.ok) {
      setStorageAvailable(false);
      setStorageNotice(
        saveRes.error ??
          'Browser storage is unavailable right now. Changes stay active in memory during this session.'
      );
    } else {
      setStorageAvailable(true);
      setLoadStatus('ok');
      setStorageNotice(null);
    }
  };

  const handleUpdateName = (name: string) => {
    commitState(updateStudentDisplayName(localState, name));
  };

  const handleUpdateDailyXpGoal = (goal: number) => {
    commitState(updateDailyXpGoal(localState, goal));
  };

  const handleCommitQuiz = (params: {
    unitId: UnitId | 'all';
    gameTemplate: string;
    items: Array<{ questionId: string; answerPayload: string }>;
  }) => {
    const res = recordCompletedQuiz(localState, params);
    commitState(res.state);
    return { quizRecord: res.quizRecord, xpEarnedDelta: res.xpEarnedDelta };
  };

  const handleCompletePracticeExercise = (exerciseId: string, response: string) => {
    const res = recordPracticeCompletion(localState, { exerciseId, response });
    commitState(res.state);
    return { record: res.record, xpEarnedDelta: res.xpEarnedDelta };
  };

  const handleCompleteQuestionPractice = (questionId: string, answerPayload: string) => {
    const res = recordQuestionAttempt(localState, { questionId, answerPayload });
    commitState(res.state);
    return {
      isCorrect: res.isCorrect,
      needsManualReview: res.needsManualReview,
      xpEarnedDelta: res.xpEarnedDelta,
      correctAnswerDisplay: res.correctAnswerDisplay,
      explanation: res.explanation,
    };
  };

  const handleSaveWritingDraft = (itemId: string, draftText: string) => {
    const next = saveWritingDraft(localState, itemId, draftText);
    commitState(next);
  };

  const handleRetryMistake = (questionId: string, answerPayload: string) => {
    const res = recordQuestionAttempt(localState, { questionId, answerPayload });
    commitState(res.state);
    return {
      isCorrect: res.isCorrect,
      xpEarnedDelta: res.xpEarnedDelta,
      correctAnswerDisplay: res.correctAnswerDisplay,
      explanation: res.explanation,
    };
  };

  const handleClearMistake = (questionId: string) => {
    commitState(clearReviewedMistake(localState, questionId));
  };

  const handleClearCorruptedStorage = () => {
    const storage = getBrowserLocalStorage();
    storage?.removeItem?.(HOME_STORAGE_KEY);
    const fresh = createDefaultLocalState();
    commitState(fresh);
  };

  const handleAwardArcadeXp = (xpDelta: number, summaryTitle: string) => {
    if (!Number.isFinite(xpDelta) || xpDelta <= 0) return;
    setLocalState((prev) => {
      const now = new Date();
      const awarded = awardLocalXp(prev, xpDelta, now);
      const next: LocalStudentState = {
        ...awarded,
        lastActivity: {
          kind: 'arcade',
          unitId: 'all',
          title: summaryTitle,
          timestamp: now.toISOString(),
        },
      };
      const saveRes = saveLocalState(next);
      if (!saveRes.ok) {
        setStorageAvailable(false);
        setStorageNotice(
          saveRes.error ??
            'Browser storage is unavailable right now. Changes stay active in memory during this session.'
        );
      } else {
        setStorageAvailable(true);
        setLoadStatus('ok');
        setStorageNotice(null);
      }
      return next;
    });
  };

  if (activeArcadeGame === 'word-blitz') {
    return (
      <WordBlitzGame
        autoStart={autoStartArcade}
        onExit={() => {
          setAutoStartArcade(false);
          setActiveArcadeGame(null);
        }}
        onAwardXp={handleAwardArcadeXp}
      />
    );
  }

  if (activeArcadeGame === 'sky-dash') {
    return (
      <SkyDashGame
        autoStart={autoStartArcade}
        onExit={() => {
          setAutoStartArcade(false);
          setActiveArcadeGame(null);
        }}
        onAwardXp={handleAwardArcadeXp}
      />
    );
  }

  if (activeArcadeGame === 'lingua-sprint') {
    return (
      <LinguaSprintGame
        autoStart={autoStartArcade}
        onExit={() => {
          setAutoStartArcade(false);
          setActiveArcadeGame(null);
        }}
        onAwardXp={handleAwardArcadeXp}
      />
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      studentName={localState.studentName}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      storageAvailable={storageAvailable}
    >
      {activeTab === 'home' && (
        <DashboardView
          state={localState}
          loadStatus={loadStatus}
          storageNotice={storageNotice}
          onUpdateName={handleUpdateName}
          onUpdateDailyXpGoal={handleUpdateDailyXpGoal}
          onNavigate={setActiveTab}
          onLaunchGame={(game) => {
            setAutoStartArcade(false);
            setActiveArcadeGame(game);
          }}
          onStartUnitQuiz={(uId) => {
            setQuizUnitFilter(uId);
            setActiveTab('quiz');
          }}
          onStartUnitPractice={(uId) => {
            setPracticeUnitFilter(uId);
            setActiveTab('practice');
          }}
          onOpenMistakeReview={() => {
            setActiveTab('progress');
            setFocusMistakesToken((t) => t + 1);
          }}
          onClearCorruptedStorage={handleClearCorruptedStorage}
        />
      )}

      {activeTab === 'quiz' && (
        <SoloQuizView
          state={localState}
          initialUnitFilter={quizUnitFilter}
          onCommitQuiz={handleCommitQuiz}
          onNavigateHome={() => setActiveTab('home')}
          onOpenMistakeReview={() => {
            setActiveTab('progress');
            setFocusMistakesToken((t) => t + 1);
          }}
        />
      )}

      {activeTab === 'practice' && (
        <PracticeLabView
          state={localState}
          initialUnitFilter={practiceUnitFilter}
          onCompletePracticeExercise={handleCompletePracticeExercise}
          onCompleteQuestionPractice={handleCompleteQuestionPractice}
          onSaveWritingDraft={handleSaveWritingDraft}
        />
      )}

      {activeTab === 'arcade' && (
        <ArcadeHubView
          onLaunchGame={(game) => {
            setAutoStartArcade(false);
            setActiveArcadeGame(game);
          }}
        />
      )}

      {activeTab === 'progress' && (
        <MyProgressView
          state={localState}
          focusMistakesToken={focusMistakesToken}
          onRetryMistake={handleRetryMistake}
          onClearMistake={handleClearMistake}
          onStartUnitPractice={(uId) => {
            setPracticeUnitFilter(uId);
            setActiveTab('practice');
          }}
          onStartUnitQuiz={(uId) => {
            setQuizUnitFilter(uId);
            setActiveTab('quiz');
          }}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
