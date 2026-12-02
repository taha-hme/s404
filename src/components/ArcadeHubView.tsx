import { Flame, Play, Rocket, Sparkles, Trophy, Wind } from 'lucide-react';
import { PHRASE_SPRINT_BEST_SCORE_KEY } from './LinguaSprintGame';
import { SKY_DASH_BEST_SCORE_KEY } from './SkyDashGame';

export type ArcadeGameId = 'word-blitz' | 'sky-dash' | 'lingua-sprint';

interface ArcadeHubViewProps {
  onLaunchGame: (game: ArcadeGameId) => void;
}

function readStoredBest(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function ArcadeHubView({ onLaunchGame }: ArcadeHubViewProps) {
  const wordBlitzBest = readStoredBest('s404_word_blitz_best_v1');
  const skyDashBest = readStoredBest(SKY_DASH_BEST_SCORE_KEY);
  const sprintBest = readStoredBest(PHRASE_SPRINT_BEST_SCORE_KEY);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium text-sky-600 dark:text-sky-400">
            S404 Study Arcade · Units 7–9
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Learn through fast 2D mini-games
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Every run reinforces Upper-Intermediate Units 7–9 vocabulary and grammar while earning up
            to +60 League XP toward your daily target.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 text-xs font-semibold shrink-0">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Syncs XP to Daily Goal</span>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Game 1: Word Blitz */}
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col">
          <div className="h-40 bg-[#070D1D] border-b border-slate-800 flex items-center justify-center relative px-6">
            <svg viewBox="0 0 280 120" className="w-full max-w-[260px] h-28" aria-hidden="true">
              <line x1="20" y1="60" x2="260" y2="60" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
              <polygon
                points="78,60 44,44 52,60 44,76"
                fill="#0284C7"
                stroke="#7DD3FC"
                strokeWidth="2.5"
              />
              <circle cx="118" cy="60" r="4" fill="#BAE6FD" />
              <circle cx="144" cy="60" r="4" fill="#BAE6FD" />
              <rect
                x="176"
                y="43"
                width="80"
                height="34"
                rx="17"
                fill="#064E3B"
                stroke="#34D399"
                strokeWidth="2.5"
              />
              <text
                x="216"
                y="64"
                textAnchor="middle"
                fill="#ECFDF5"
                fontSize="13"
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
              >
                hoax
              </text>
              <rect
                x="110"
                y="14"
                width="68"
                height="24"
                rx="6"
                fill="#2D1A06"
                stroke="#F59E0B"
                strokeWidth="1.8"
              />
              <text
                x="144"
                y="30"
                textAnchor="middle"
                fill="#FDE68A"
                fontSize="11"
                fontWeight="600"
                fontFamily="system-ui, sans-serif"
              >
                alibi
              </text>
            </svg>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Rocket className="w-5 h-5 text-sky-500" />
                  Word Blitz
                </h3>
                <span className="font-mono text-xs text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  Best {wordBlitzBest}
                </span>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                2D Arena Shooter &amp; Word Catcher. Read the white clue card at the top, shoot or
                collect the matching word tile, and dodge distractors.
              </p>

              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
                WASD / Arrows Move · Space / Click Blast · Shift Dash
              </div>
            </div>

            <button
              type="button"
              data-testid="arcade-launch-word-blitz"
              onClick={() => onLaunchGame('word-blitz')}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Word Blitz
            </button>
          </div>
        </article>

        {/* Game 2: Sky Dash */}
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col">
          <div className="h-40 bg-[#070E1F] border-b border-slate-800 flex items-center justify-center relative px-6">
            <svg viewBox="0 0 280 120" className="w-full max-w-[260px] h-28" aria-hidden="true">
              <line x1="16" y1="100" x2="264" y2="100" stroke="#38BDF8" strokeWidth="2.5" />
              <line
                x1="196"
                y1="14"
                x2="196"
                y2="98"
                stroke="rgba(125,211,252,0.35)"
                strokeWidth="2"
                strokeDasharray="5 5"
              />
              <polygon
                points="46,64 90,54 52,40 58,53"
                fill="#D97706"
                stroke="#FDE68A"
                strokeWidth="2.2"
              />
              <rect
                x="154"
                y="20"
                width="84"
                height="28"
                rx="8"
                fill="#0F1C36"
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <text
                x="196"
                y="38"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="12"
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
              >
                unless
              </text>
              <rect
                x="154"
                y="62"
                width="84"
                height="28"
                rx="8"
                fill="#0F1C36"
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <text
                x="196"
                y="80"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="12"
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
              >
                if only
              </text>
              <polygon points="122,42 130,52 122,62 114,52" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wind className="w-5 h-5 text-amber-500" />
                  Sky Dash
                </h3>
                <span className="font-mono text-xs text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  Best {skyDashBest}
                </span>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                2D Side-Scrolling Glider Runner. Double-jump and dive through the right Units 7–9
                grammar gate while dodging skyline barriers and red interceptors.
              </p>

              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
                Space / W / Up Jump (x2) · S / Down Dive · Shift Dash
              </div>
            </div>

            <button
              type="button"
              data-testid="arcade-launch-sky-dash"
              onClick={() => onLaunchGame('sky-dash')}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Sky Dash
            </button>
          </div>
        </article>

        {/* Game 3: Phrase Sprint (Duolingo-inspired Lesson Game) */}
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col">
          <div className="h-40 bg-[#070E1F] border-b border-slate-800 flex items-center justify-center relative px-6">
            <svg viewBox="0 0 280 120" className="w-full max-w-[260px] h-28" aria-hidden="true">
              <rect x="24" y="18" width="232" height="10" rx="5" fill="#1E293B" />
              <rect x="24" y="18" width="160" height="10" rx="5" fill="#58CC02" />
              <rect x="24" y="42" width="108" height="28" rx="8" fill="#122244" stroke="#60A5FA" strokeWidth="2" />
              <text x="78" y="60" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="700" fontFamily="system-ui, sans-serif">
                What annoys...
              </text>
              <rect x="148" y="42" width="108" height="28" rx="8" fill="#064E3B" stroke="#58CC02" strokeWidth="2" />
              <text x="202" y="60" textAnchor="middle" fill="#ECFDF5" fontSize="11" fontWeight="700" fontFamily="system-ui, sans-serif">
                cleft focus
              </text>
              <rect x="64" y="80" width="152" height="26" rx="8" fill="#58CC02" />
              <text x="140" y="97" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="system-ui, sans-serif">
                CHECK · +120 XP
              </text>
            </svg>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-[#58CC02]" />
                  Phrase Sprint
                </h3>
                <span className="font-mono text-xs text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  Best {sprintBest}
                </span>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Duolingo-style English Challenge. Match word pairs, build Units 7–9 sentences from
                tiles, stack streaks, and get instant grammar explanations.
              </p>

              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
                Tap Tiles or 1–4 Keys · Enter Check / Continue · 8 Rounds
              </div>
            </div>

            <button
              type="button"
              data-testid="arcade-launch-phrase-sprint"
              onClick={() => onLaunchGame('lingua-sprint')}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#58CC02] hover:bg-[#61DA04] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Phrase Sprint
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
