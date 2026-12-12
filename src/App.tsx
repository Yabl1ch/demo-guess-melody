import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  Check,
  Maximize2,
  Minimize2,
  Music2,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import { cloneDefaultGameState } from './data/defaultGame';
import type { GameState, RoundItem } from './types/game';
import { CategoryIcon, StudioVinylMark } from './components/CategoryIcon';
import { HostEditorModal } from './components/HostEditorModal';
import { ResetConfirmModal } from './components/ResetConfirmModal';
import { RoundModal } from './components/RoundModal';
import { Scoreboard } from './components/Scoreboard';

const STORAGE_KEY = 'guess-melody-studio-v1';
const TEAM_ACCENTS = ['#F5A623', '#4EBA87', '#E06C88', '#5DA9E9'];

function loadSavedState(): GameState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultGameState();
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.teams)) {
      return cloneDefaultGameState();
    }
    return parsed;
  } catch (err) {
    console.warn('[App] Could not read saved game state, using defaults:', err);
    return cloneDefaultGameState();
  }
}

function saveState(state: GameState): void {
  try {
    const serializable: GameState = {
      teams: state.teams,
      categories: state.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map(({ customAudioUrl: _u, customAudioName: _n, ...rest }) => rest),
      })),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch (err) {
    console.warn('[App] Could not persist game state:', err);
  }
}

export function App() {
  const [game, setGame] = useState<GameState>(() => loadSavedState());
  const [activeRoundId, setActiveRoundId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  // Persist changes safely
  useEffect(() => {
    saveState(game);
  }, [game]);

  // Cleanup any created object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  // Smooth inertial scroll (Lenis), disabled automatically on prefers-reduced-motion
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Track native Fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('[App] Fullscreen toggle unavailable:', err);
    }
  }, []);

  // Active round lookup
  const activeSelection = useMemo(() => {
    if (!activeRoundId) return { round: null, category: null };
    for (const cat of game.categories) {
      const found = cat.rounds.find((r) => r.id === activeRoundId);
      if (found) return { round: found, category: cat };
    }
    return { round: null, category: null };
  }, [game.categories, activeRoundId]);

  const totalRounds = useMemo(
    () => game.categories.reduce((acc, c) => acc + c.rounds.length, 0),
    [game.categories],
  );
  const playedRounds = useMemo(
    () => game.categories.reduce((acc, c) => acc + c.rounds.filter((r) => r.played).length, 0),
    [game.categories],
  );
  const customTracksCount = useMemo(
    () =>
      game.categories.reduce(
        (acc, c) => acc + c.rounds.filter((r) => Boolean(r.customAudioUrl)).length,
        0,
      ),
    [game.categories],
  );

  // Award points to team (safely handles re-awarding without double-counting)
  const handleAwardTeam = useCallback((roundId: string, newTeamId: string | null) => {
    setGame((prev) => {
      let targetPoints = 0;
      let prevTeamId: string | null = null;

      for (const cat of prev.categories) {
        const r = cat.rounds.find((item) => item.id === roundId);
        if (r) {
          targetPoints = r.points;
          prevTeamId = r.awardedTeamId;
          break;
        }
      }

      const nextCategories = prev.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map((r) =>
          r.id === roundId ? { ...r, played: true, awardedTeamId: newTeamId } : r,
        ),
      }));

      const nextTeams = prev.teams.map((team) => {
        let delta = 0;
        if (prevTeamId === team.id) delta -= targetPoints;
        if (newTeamId === team.id) delta += targetPoints;
        return delta !== 0 ? { ...team, score: Math.max(0, team.score + delta) } : team;
      });

      return { categories: nextCategories, teams: nextTeams };
    });
  }, []);

  const handleAdjustTeamScore = useCallback((teamId: string, delta: number) => {
    setGame((prev) => ({
      ...prev,
      teams: prev.teams.map((t) =>
        t.id === teamId ? { ...t, score: Math.max(0, t.score + delta) } : t,
      ),
    }));
  }, []);

  const handleRenameTeam = useCallback((teamId: string, name: string) => {
    setGame((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, name } : t)),
    }));
  }, []);

  const handleAddTeam = useCallback(() => {
    setGame((prev) => {
      if (prev.teams.length >= 4) return prev;
      const idx = prev.teams.length;
      return {
        ...prev,
        teams: [
          ...prev.teams,
          {
            id: `team-${Date.now()}`,
            name: `Команда ${idx + 1}`,
            score: 0,
            accent: TEAM_ACCENTS[idx % TEAM_ACCENTS.length],
          },
        ],
      };
    });
  }, []);

  const handleRemoveTeam = useCallback((teamId: string) => {
    setGame((prev) => {
      if (prev.teams.length <= 2) return prev;
      return {
        ...prev,
        teams: prev.teams.filter((t) => t.id !== teamId),
        categories: prev.categories.map((cat) => ({
          ...cat,
          rounds: cat.rounds.map((r) =>
            r.awardedTeamId === teamId ? { ...r, awardedTeamId: null } : r,
          ),
        })),
      };
    });
  }, []);

  const handleUpdateCategory = useCallback((categoryId: string, name: string, subtitle: string) => {
    setGame((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId ? { ...c, name, subtitle } : c,
      ),
    }));
  }, []);

  const handleUpdateRound = useCallback((roundId: string, patch: Partial<RoundItem>) => {
    setGame((prev) => ({
      ...prev,
      categories: prev.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map((r) => (r.id === roundId ? { ...r, ...patch } : r)),
      })),
    }));
  }, []);

  const handleAttachAudio = useCallback((roundId: string, file: File) => {
    const nextUrl = URL.createObjectURL(file);
    objectUrlsRef.current.add(nextUrl);

    setGame((prev) => ({
      ...prev,
      categories: prev.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map((r) => {
          if (r.id !== roundId) return r;
          if (r.customAudioUrl) {
            URL.revokeObjectURL(r.customAudioUrl);
            objectUrlsRef.current.delete(r.customAudioUrl);
          }
          return {
            ...r,
            customAudioUrl: nextUrl,
            customAudioName: file.name,
          };
        }),
      })),
    }));
  }, []);

  const handleRemoveAudio = useCallback((roundId: string) => {
    setGame((prev) => ({
      ...prev,
      categories: prev.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map((r) => {
          if (r.id !== roundId) return r;
          if (r.customAudioUrl) {
            URL.revokeObjectURL(r.customAudioUrl);
            objectUrlsRef.current.delete(r.customAudioUrl);
          }
          return {
            ...r,
            customAudioUrl: undefined,
            customAudioName: undefined,
          };
        }),
      })),
    }));
  }, []);

  const handleResetGameMatch = useCallback(() => {
    setGame((prev) => ({
      teams: prev.teams.map((t) => ({ ...t, score: 0 })),
      categories: prev.categories.map((cat) => ({
        ...cat,
        rounds: cat.rounds.map((r) => ({ ...r, played: false, awardedTeamId: null })),
      })),
    }));
    setResetOpen(false);
  }, []);

  const handleResetAllDefaults = useCallback(() => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    setGame(cloneDefaultGameState());
  }, []);

  return (
    <div className="studio-grain min-h-[100dvh] flex flex-col">
      <div className="w-full max-w-[1440px] mx-auto flex-1 flex flex-col justify-between gap-4 sm:gap-5 px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        {/* Top Studio Header */}
        <header
          className="reveal-cascade flex flex-wrap items-center justify-between gap-3"
          style={{ ['--reveal-delay' as string]: '0ms' }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <StudioVinylMark className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-lg sm:text-2xl lg:text-[26px] font-extrabold tracking-tight text-[#F7F3EB] leading-none">
                  УГАДАЙ МЕЛОДИЮ
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5A623]/12 border border-[#F5A623]/30 px-2.5 py-1 text-[11px] font-mono-num font-semibold text-[#FFD479]">
                  <Volume2 className="w-3 h-3 text-[#F5A623]" aria-hidden="true" />
                  {playedRounds}/{totalRounds} РАУНДОВ
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#B8AEA2] mt-1 truncate">
                Интерактивный эфир для экрана и ТВ ·{' '}
                {customTracksCount > 0
                  ? `Загружено своих MP3: ${customTracksCount}`
                  : 'Встроенный офлайн-синтезатор и загрузка своих MP3'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#1D1824] hover:bg-[#272030] border border-[#F7F3EB]/[0.12] hover:border-[#F5A623]/45 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#F7F3EB] cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
              <span>Редактор раундов</span>
            </button>

            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#1D1824] hover:bg-[#272030] border border-[#F7F3EB]/[0.1] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#B8AEA2] hover:text-[#F7F3EB] cursor-pointer"
              title="Сбросить очки и открыть все ячейки"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Сбросить игру</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#F5A623] hover:bg-[#FFBE4D] text-[#110F14] font-semibold px-3.5 py-2.5 text-xs sm:text-sm shadow-[0_6px_20px_rgba(245,166,35,0.25)] cursor-pointer"
              aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'Открыть на весь экран'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden md:inline">Обычный экран</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden md:inline">На весь экран</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main 5×4 TV Game Board */}
        <main
          aria-label="Игровое поле категорий и баллов"
          className="flex-1 flex flex-col justify-center gap-2.5 sm:gap-3"
        >
          {game.categories.map((category, rowIdx) => (
            <section
              key={category.id}
              aria-label={category.name}
              className="reveal-cascade grid grid-cols-1 md:grid-cols-[290px_1fr] lg:grid-cols-[355px_1fr] gap-2.5 sm:gap-3 items-stretch"
              style={{ ['--reveal-delay' as string]: `${45 + rowIdx * 45}ms` }}
            >
              {/* Category Header Cell */}
              <div className="flex items-center gap-3.5 rounded-2xl bg-[#18141E]/95 border border-[#F7F3EB]/[0.09] px-4 py-3 sm:py-3.5 shadow-[inset_0_1px_0_rgba(255,235,205,0.05)]">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5A623]/[0.12] border border-[#F5A623]/28 text-[#F5A623]">
                  <CategoryIcon name={category.icon} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-[15px] lg:text-[15.5px] font-bold text-[#F7F3EB] leading-snug">
                    {category.name}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#9C9187] mt-0.5 leading-snug">
                    {category.subtitle}
                  </p>
                </div>
              </div>

              {/* 4 Point Tiles */}
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {category.rounds.map((round) => {
                  const winnerTeam = round.awardedTeamId
                    ? game.teams.find((t) => t.id === round.awardedTeamId)
                    : null;

                  return (
                    <button
                      key={round.id}
                      type="button"
                      data-testid={`tile-${round.id}`}
                      onClick={() => setActiveRoundId(round.id)}
                      className={`board-tile group relative flex flex-col items-center justify-center min-h-[72px] sm:min-h-[84px] lg:min-h-[96px] rounded-2xl border px-2 py-3 cursor-pointer ${
                        round.played
                          ? 'bg-[#141118]/80 border-[#F7F3EB]/[0.06] opacity-55 hover:opacity-85'
                          : round.points === 500
                            ? 'bg-[#1F1926] border-[#F5A623]/[0.24] shadow-[inset_0_1px_0_rgba(255,220,160,0.1)]'
                            : 'bg-[#1C1722] border-[#F7F3EB]/[0.1] shadow-[inset_0_1px_0_rgba(255,235,205,0.06)]'
                      }`}
                      aria-label={`${category.name}, ${round.points} баллов${round.played ? ', сыграно' : ''}`}
                    >
                      {/* Top-right custom MP3 badge or played checkmark */}
                      {round.played ? (
                        <span
                          className="absolute top-2 right-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4EBA87]/20 border border-[#4EBA87]/40 text-[#79DFAF]"
                          title="Раунд сыгран"
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                        </span>
                      ) : round.customAudioUrl ? (
                        <span
                          className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#4EBA87]/15 border border-[#4EBA87]/35 px-1.5 py-0.5 text-[9px] font-mono-num font-semibold text-[#79DFAF]"
                          title={`Загружен файл: ${round.customAudioName ?? 'MP3'}`}
                        >
                          <Music2 className="w-2.5 h-2.5" aria-hidden="true" />
                          MP3
                        </span>
                      ) : null}

                      {/* Points Number */}
                      <span
                        className={`font-mono-num text-xl sm:text-3xl lg:text-[34px] font-bold tracking-tight leading-none transition-colors ${
                          round.played
                            ? 'text-[#7A7069] line-through decoration-[#7A7069]/60'
                            : 'text-[#F5A623] group-hover:text-[#FFD479]'
                        }`}
                      >
                        {round.points}
                      </span>

                      {/* Subtle sub-caption */}
                      <span className="mt-1 text-[10px] sm:text-[11px] text-[#8C817A] max-w-full truncate px-1">
                        {round.played
                          ? winnerTeam
                            ? winnerTeam.name
                            : 'Сыграно'
                          : 'баллов'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </main>

        {/* Bottom Team Scoreboard */}
        <Scoreboard
          teams={game.teams}
          onAdjustScore={handleAdjustTeamScore}
          onRenameTeam={handleRenameTeam}
        />
      </div>

      {/* Round Player Dialog */}
      <RoundModal
        round={activeSelection.round}
        category={activeSelection.category}
        teams={game.teams}
        onClose={() => setActiveRoundId(null)}
        onAwardTeam={handleAwardTeam}
      />

      {/* Host Constructor & MP3 Editor Dialog */}
      <HostEditorModal
        open={editorOpen}
        categories={game.categories}
        teams={game.teams}
        onClose={() => setEditorOpen(false)}
        onUpdateCategory={handleUpdateCategory}
        onUpdateRound={handleUpdateRound}
        onAttachAudio={handleAttachAudio}
        onRemoveAudio={handleRemoveAudio}
        onRenameTeam={handleRenameTeam}
        onAdjustTeamScore={handleAdjustTeamScore}
        onAddTeam={handleAddTeam}
        onRemoveTeam={handleRemoveTeam}
        onResetDefaults={handleResetAllDefaults}
      />

      {/* Clean Reset Confirmation Dialog */}
      <ResetConfirmModal
        open={resetOpen}
        onCancel={() => setResetOpen(false)}
        onConfirm={handleResetGameMatch}
      />
    </div>
  );
}

export default App;
