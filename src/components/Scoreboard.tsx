import { useState } from 'react';
import { Crown, Minus, Pencil, Plus } from 'lucide-react';
import type { Team } from '../types/game';

interface ScoreboardProps {
  teams: Team[];
  onAdjustScore: (teamId: string, delta: number) => void;
  onRenameTeam: (teamId: string, name: string) => void;
}

export function Scoreboard({ teams, onAdjustScore, onRenameTeam }: ScoreboardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const maxScore = Math.max(...teams.map((t) => t.score), 0);

  return (
    <section
      aria-label="Табло команд"
      className="reveal-cascade"
      style={{ ['--reveal-delay' as string]: '260ms' }}
    >
      <div
        className={`grid gap-3 ${
          teams.length === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : teams.length === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {teams.map((team) => {
          const isLeader = maxScore > 0 && team.score === maxScore;
          const isEditing = editingId === team.id;

          return (
            <div
              key={team.id}
              className={`relative flex items-center justify-between gap-3 rounded-2xl px-4 py-3 border transition-all duration-300 ${
                isLeader
                  ? 'bg-[#211B27] border-[#F5A623]/55 shadow-[0_8px_28px_-10px_rgba(245,166,35,0.3)]'
                  : 'bg-[#17131D]/90 border-[#F7F3EB]/[0.08]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className="h-9 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: team.accent }}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {isLeader && (
                      <Crown
                        className="w-3.5 h-3.5 text-[#F5A623] shrink-0"
                        aria-label="Лидер игры"
                      />
                    )}

                    {isEditing ? (
                      <input
                        type="text"
                        autoFocus
                        value={team.name}
                        onChange={(e) => onRenameTeam(team.id, e.target.value)}
                        onBlur={() => setEditingId(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        aria-label="Редактировать название команды"
                        className="w-full rounded-md bg-[#110F14] border border-[#F5A623]/60 px-2 py-0.5 text-sm font-semibold text-[#F7F3EB] focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingId(team.id)}
                        className="group inline-flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                        title="Нажмите, чтобы переименовать команду"
                      >
                        <span className="truncate text-sm sm:text-[15px] font-semibold text-[#F7F3EB] group-hover:text-[#FFD479] transition-colors">
                          {team.name}
                        </span>
                        <Pencil
                          className="w-3 h-3 text-[#7A7069] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8C817A]">
                    {isLeader ? 'Лидирует в эфире' : 'Счёт команды'}
                  </p>
                </div>
              </div>

              {/* Score + Manual +/- */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onAdjustScore(team.id, -100)}
                  className="studio-btn inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F7F3EB]/[0.05] hover:bg-[#F7F3EB]/[0.12] border border-[#F7F3EB]/[0.08] text-[#B8AEA2] hover:text-[#F7F3EB] cursor-pointer"
                  aria-label={`Вычесть 100 баллов у команды ${team.name}`}
                  title="-100 баллов"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <span
                  data-testid={`team-score-${team.id}`}
                  className="font-mono-num text-xl sm:text-2xl font-bold text-[#F5A623] min-w-[54px] text-center"
                >
                  {team.score}
                </span>

                <button
                  type="button"
                  onClick={() => onAdjustScore(team.id, 100)}
                  className="studio-btn inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F7F3EB]/[0.05] hover:bg-[#F5A623]/20 border border-[#F7F3EB]/[0.08] hover:border-[#F5A623]/40 text-[#B8AEA2] hover:text-[#FFD479] cursor-pointer"
                  aria-label={`Добавить 100 баллов команде ${team.name}`}
                  title="+100 баллов"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
