import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Eye,
  Lightbulb,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine, type PlaybackSnapshot } from '../audio/soundEngine';
import type { Category, RoundItem, Team } from '../types/game';
import { AudioEqualizer } from './AudioEqualizer';
import { CategoryIcon } from './CategoryIcon';

interface RoundModalProps {
  round: RoundItem | null;
  category: Category | null;
  teams: Team[];
  onClose: () => void;
  onAwardTeam: (roundId: string, teamId: string | null) => void;
}

const TIMER_INITIAL_SEC = 15;

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function RoundModal({
  round,
  category,
  teams,
  onClose,
  onAwardTeam,
}: RoundModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [playback, setPlayback] = useState<PlaybackSnapshot>(() => soundEngine.getSnapshot());
  const [volume, setVolume] = useState<number>(() => soundEngine.getVolume());
  const [muted, setMuted] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(TIMER_INITIAL_SEC);
  const [timerExpired, setTimerExpired] = useState(false);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [justAwardedTeamId, setJustAwardedTeamId] = useState<string | null>(null);

  // Open / close native <dialog> via showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (round) {
      soundEngine.loadRound(round.patternId, round.customAudioUrl);
      setTimeLeft(TIMER_INITIAL_SEC);
      setTimerExpired(false);
      setAnswerRevealed(round.played);
      setHintOpen(false);
      setJustAwardedTeamId(round.awardedTeamId);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      soundEngine.stop();
      dialog.close();
    }
  }, [round]);

  // Subscribe to soundEngine + smooth progress polling while playing
  useEffect(() => {
    const unsub = soundEngine.subscribe((snap) => setPlayback(snap));
    return unsub;
  }, []);

  useEffect(() => {
    if (!round || !playback.isPlaying) return;
    const id = window.setInterval(() => {
      setPlayback(soundEngine.getSnapshot());
    }, 80);
    return () => window.clearInterval(id);
  }, [round, playback.isPlaying]);

  // 15-second countdown timer linked to playback
  useEffect(() => {
    if (!round || !playback.isPlaying || answerRevealed || timeLeft <= 0) return;

    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, Number((prev - 0.1).toFixed(1)));
        if (next === 0 && prev > 0) {
          setTimerExpired(true);
          soundEngine.pause();
          soundEngine.playChime('timeup');
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(id);
  }, [round, playback.isPlaying, answerRevealed, timeLeft]);

  const handleClose = useCallback(() => {
    soundEngine.stop();
    onClose();
  }, [onClose]);

  const handleTogglePlay = useCallback(() => {
    if (timeLeft <= 0) {
      setTimeLeft(TIMER_INITIAL_SEC);
      setTimerExpired(false);
    }
    void soundEngine.togglePlay();
  }, [timeLeft]);

  const handleRestart = useCallback(() => {
    setTimeLeft(TIMER_INITIAL_SEC);
    setTimerExpired(false);
    void soundEngine.restart();
  }, []);

  const handleResetTimer = useCallback(() => {
    setTimeLeft(TIMER_INITIAL_SEC);
    setTimerExpired(false);
  }, []);

  const handleRevealAnswer = useCallback(() => {
    if (!answerRevealed) {
      setAnswerRevealed(true);
      soundEngine.playChime('reveal');
    }
  }, [answerRevealed]);

  const handleAward = useCallback(
    (teamId: string | null) => {
      if (!round) return;
      soundEngine.stop();
      if (teamId) {
        soundEngine.playChime('award');
      }
      setJustAwardedTeamId(teamId);
      onAwardTeam(round.id, teamId);
    },
    [round, onAwardTeam],
  );

  // Hotkeys while round dialog is open: Space (Play/Pause), R (Reveal)
  useEffect(() => {
    if (!round) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
        e.preventDefault();
        handleRevealAnswer();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [round, handleTogglePlay, handleRevealAnswer]);

  const handleVolumeChange = (nextVal: number) => {
    setVolume(nextVal);
    setMuted(nextVal === 0);
    soundEngine.setVolume(nextVal);
  };

  const handleToggleMute = () => {
    if (muted) {
      const restored = volume > 0 ? volume : 0.78;
      setMuted(false);
      setVolume(restored);
      soundEngine.setVolume(restored);
    } else {
      setMuted(true);
      soundEngine.setVolume(0);
    }
  };

  const progressPct =
    playback.duration > 0 ? Math.min(100, (playback.currentTime / playback.duration) * 100) : 0;
  const isLowTime = timeLeft > 0 && timeLeft <= 5;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="round-modal-title"
      className="studio-dialog"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleClose();
        }
      }}
    >
      {round && category && (
        <div className="dialog-panel relative rounded-3xl bg-[#191520] border border-[#F7F3EB]/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.75)] overflow-hidden">
          {/* Warm top hairline spotlight */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent, rgba(245, 166, 35, 0.65), transparent)',
            }}
          />

          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 pt-5 pb-4 border-b border-[#F7F3EB]/[0.08]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/30 text-[#F5A623]">
                <CategoryIcon name={category.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.16em] text-[#B8AEA2]">
                  {category.name}
                </p>
                <h1
                  id="round-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-[#F7F3EB] truncate"
                >
                  Раунд на{' '}
                  <span className="font-mono-num text-[#F5A623]">{round.points}</span> баллов
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F3EB]/[0.06] border border-[#F7F3EB]/[0.09] px-3 py-1.5 text-xs text-[#B8AEA2]">
                <Music2 className="w-3.5 h-3.5 text-[#F5A623]" aria-hidden="true" />
                <span className="max-w-[170px] truncate">
                  {round.customAudioName ? round.customAudioName : 'Студийный синт'}
                </span>
              </span>

              <button
                type="button"
                onClick={handleClose}
                className="studio-btn inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F3EB]/[0.06] border border-[#F7F3EB]/[0.1] text-[#B8AEA2] hover:text-[#F7F3EB] hover:bg-[#F7F3EB]/[0.12] cursor-pointer"
                aria-label="Закрыть окно раунда"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Main Stage */}
          <div className="p-5 sm:p-7 space-y-5 max-h-[calc(100dvh-160px)] overflow-y-auto">
            {/* Equalizer + Countdown Row */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_210px] gap-4 items-stretch">
              <div className="space-y-3">
                <AudioEqualizer isPlaying={playback.isPlaying} />

                {/* Seekable progress bar */}
                <div className="space-y-1.5">
                  <div className="relative flex items-center">
                    <div className="w-full h-2 rounded-full bg-[#F7F3EB]/[0.09] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C87D12] via-[#F5A623] to-[#FFD479] transition-[width] duration-100"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, playback.duration)}
                      step={0.1}
                      value={playback.currentTime}
                      onChange={(e) => soundEngine.seek(Number(e.target.value))}
                      aria-label="Перемотка фрагмента"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num text-[#B8AEA2]">
                    <span>{formatTime(playback.currentTime)}</span>
                    <span>{formatTime(playback.duration)}</span>
                  </div>
                </div>
              </div>

              {/* 15-Second Countdown Studio Clock */}
              <div
                className={`flex flex-col justify-between rounded-2xl p-4 border transition-colors duration-300 ${
                  timerExpired || isLowTime
                    ? 'bg-[#2B151E] border-[#E05A74]/45'
                    : 'bg-[#131018] border-[#F7F3EB]/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-[#B8AEA2]">
                    <Clock className="w-3.5 h-3.5 text-[#F5A623]" aria-hidden="true" />
                    Таймер
                  </span>
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    className="studio-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#B8AEA2] hover:text-[#F7F3EB] hover:bg-[#F7F3EB]/[0.08] cursor-pointer"
                    title="Сбросить таймер на 15 секунд"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Сброс
                  </button>
                </div>

                <div className="my-2 text-center">
                  <div
                    className={`font-mono-num text-4xl font-bold tracking-tight ${
                      timerExpired || isLowTime ? 'text-[#FF7A93]' : 'text-[#F7F3EB]'
                    }`}
                  >
                    {timeLeft.toFixed(1)}
                    <span className="text-lg font-medium text-[#B8AEA2] ml-0.5">с</span>
                  </div>
                  <p className="text-[11px] text-[#B8AEA2] mt-1">
                    {timerExpired
                      ? 'Время вышло!'
                      : playback.isPlaying
                        ? 'Идёт отсчёт раунда'
                        : 'На паузе'}
                  </p>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#F7F3EB]/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-100 ${
                      timerExpired || isLowTime ? 'bg-[#E05A74]' : 'bg-[#F5A623]'
                    }`}
                    style={{ width: `${(timeLeft / TIMER_INITIAL_SEC) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Playback Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#141119] border border-[#F7F3EB]/[0.08] px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  autoFocus
                  onClick={handleTogglePlay}
                  className="studio-btn inline-flex items-center gap-2.5 rounded-xl bg-[#F5A623] hover:bg-[#FFBE4D] text-[#110F14] font-semibold px-6 py-3 text-base shadow-[0_8px_24px_rgba(245,166,35,0.3)] cursor-pointer"
                >
                  {playback.isPlaying ? (
                    <>
                      <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                      Пауза
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                      Играть фрагмент
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleRestart}
                  className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#F7F3EB]/[0.06] hover:bg-[#F7F3EB]/[0.12] border border-[#F7F3EB]/[0.1] text-[#F7F3EB] px-4 py-3 text-sm font-medium cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  С начала
                </button>

                <button
                  type="button"
                  onClick={() => setHintOpen((prev) => !prev)}
                  className={`studio-btn inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium cursor-pointer ${
                    hintOpen
                      ? 'bg-[#F5A623]/15 border-[#F5A623]/40 text-[#FFD479]'
                      : 'bg-[#F7F3EB]/[0.04] hover:bg-[#F7F3EB]/[0.1] border-[#F7F3EB]/[0.1] text-[#B8AEA2]'
                  }`}
                >
                  <Lightbulb className="w-4 h-4" aria-hidden="true" />
                  Подсказка
                </button>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="studio-btn inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#B8AEA2] hover:text-[#F7F3EB] hover:bg-[#F7F3EB]/[0.08] cursor-pointer"
                  aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Громкость воспроизведения"
                  className="studio-range w-24 sm:w-28"
                />
              </div>
            </div>

            {/* Optional Hint Box */}
            {hintOpen && (
              <div className="animate-answer-reveal flex items-start gap-3 rounded-2xl bg-[#F5A623]/[0.09] border border-[#F5A623]/30 px-4 py-3 text-sm text-[#F7E6C4]">
                <Lightbulb className="w-4 h-4 mt-0.5 shrink-0 text-[#F5A623]" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-[#F5A623]">Подсказка ведущего: </span>
                  {round.hint}
                </div>
              </div>
            )}

            {/* Answer Reveal + Score Award Block */}
            {!answerRevealed ? (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-[#141119] border border-dashed border-[#F7F3EB]/[0.16] p-5">
                <div className="text-center sm:text-left">
                  <p className="text-sm font-medium text-[#F7F3EB]">Ответ скрыт для игроков</p>
                  <p className="text-xs text-[#B8AEA2] mt-0.5">
                    Нажмите кнопку ниже или клавишу <kbd className="font-mono-num px-1.5 py-0.5 rounded bg-[#F7F3EB]/10 text-[#F7F3EB]">R</kbd>, когда команды будут готовы.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRevealAnswer}
                  className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#F7F3EB] hover:bg-white text-[#110F14] font-semibold px-6 py-3 text-sm sm:text-base cursor-pointer shrink-0"
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  Показать ответ
                </button>
              </div>
            ) : (
              <div className="animate-answer-reveal rounded-2xl bg-gradient-to-br from-[#231C28] to-[#17131D] border border-[#F5A623]/35 p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#4EBA87]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Правильный ответ
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F3EB] mt-1.5 leading-tight">
                      {round.title}
                    </h2>
                    <p className="text-base text-[#D6CEC3] mt-1">
                      {round.artist}
                      {round.year ? (
                        <span className="font-mono-num text-[#F5A623] ml-2">· {round.year}</span>
                      ) : null}
                    </p>
                  </div>

                  {justAwardedTeamId && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4EBA87]/15 border border-[#4EBA87]/35 px-3 py-1.5 text-xs font-semibold text-[#79DFAF]">
                      <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                      Начислено: {teams.find((t) => t.id === justAwardedTeamId)?.name ?? 'Команда'}
                    </span>
                  )}
                </div>

                {/* Team Award Buttons */}
                <div className="pt-4 border-t border-[#F7F3EB]/[0.09] space-y-2.5">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#B8AEA2]">
                    Начислить +{round.points} баллов команде:
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {teams.map((team) => {
                      const isWinner = justAwardedTeamId === team.id;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          onClick={() => handleAward(team.id)}
                          className={`studio-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border cursor-pointer ${
                            isWinner
                              ? 'bg-[#4EBA87] border-[#4EBA87] text-[#0D1913]'
                              : 'bg-[#F7F3EB]/[0.06] hover:bg-[#F5A623] border-[#F7F3EB]/[0.14] hover:border-[#F5A623] text-[#F7F3EB] hover:text-[#110F14]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: isWinner ? '#0D1913' : team.accent }}
                          />
                          <span className="font-mono-num">+{round.points}</span>
                          <span>{team.name}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleAward(null)}
                      className="studio-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium bg-transparent hover:bg-[#F7F3EB]/[0.08] border border-[#F7F3EB]/[0.12] text-[#B8AEA2] hover:text-[#F7F3EB] cursor-pointer"
                    >
                      Никто не угадал
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-3.5 bg-[#141118] border-t border-[#F7F3EB]/[0.08]">
            <div className="hidden sm:flex items-center gap-3 text-xs text-[#8C817A]">
              <span>
                <kbd className="font-mono-num px-1.5 py-0.5 rounded bg-[#F7F3EB]/[0.07] text-[#D6CEC3] mr-1">
                  Space
                </kbd>
                Играть / Пауза
              </span>
              <span>
                <kbd className="font-mono-num px-1.5 py-0.5 rounded bg-[#F7F3EB]/[0.07] text-[#D6CEC3] mr-1">
                  R
                </kbd>
                Ответ
              </span>
              <span>
                <kbd className="font-mono-num px-1.5 py-0.5 rounded bg-[#F7F3EB]/[0.07] text-[#D6CEC3] mr-1">
                  Esc
                </kbd>
                К полю
              </span>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#F7F3EB]/[0.08] hover:bg-[#F7F3EB]/[0.15] border border-[#F7F3EB]/[0.12] text-[#F7F3EB] px-4 py-2.5 text-sm font-medium cursor-pointer ml-auto"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Вернуться к полю
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
