import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Music,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { Category, RoundItem, Team } from '../types/game';
import { CategoryIcon } from './CategoryIcon';

interface HostEditorModalProps {
  open: boolean;
  categories: Category[];
  teams: Team[];
  onClose: () => void;
  onUpdateCategory: (categoryId: string, name: string, subtitle: string) => void;
  onUpdateRound: (roundId: string, patch: Partial<RoundItem>) => void;
  onAttachAudio: (roundId: string, file: File) => void;
  onRemoveAudio: (roundId: string) => void;
  onRenameTeam: (teamId: string, name: string) => void;
  onAdjustTeamScore: (teamId: string, delta: number) => void;
  onAddTeam: () => void;
  onRemoveTeam: (teamId: string) => void;
  onResetDefaults: () => void;
}

export function HostEditorModal({
  open,
  categories,
  teams,
  onClose,
  onUpdateCategory,
  onUpdateRound,
  onAttachAudio,
  onRemoveAudio,
  onRenameTeam,
  onAdjustTeamScore,
  onAddTeam,
  onRemoveTeam,
  onResetDefaults,
}: HostEditorModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeTab, setActiveTab] = useState<'rounds' | 'teams'>('rounds');
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id ?? '');
  const [dragOverRoundId, setDragOverRoundId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setConfirmReset(false);
      if (!categories.some((c) => c.id === selectedCatId) && categories[0]) {
        setSelectedCatId(categories[0].id);
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, categories, selectedCatId]);

  const activeCategory = categories.find((c) => c.id === selectedCatId) ?? categories[0];

  const handleFileList = (roundId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name)) {
      console.warn('[HostEditor] Unsupported file type:', file.type, file.name);
      return;
    }
    onAttachAudio(roundId, file);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="editor-modal-title"
      className="studio-dialog studio-dialog-wide"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      {open && (
        <div className="dialog-panel relative flex flex-col max-h-[calc(100dvh-28px)] rounded-3xl bg-[#191520] border border-[#F7F3EB]/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.78)] overflow-hidden">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 pt-5 pb-4 border-b border-[#F7F3EB]/[0.08]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/30 text-[#F5A623]">
                <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1
                  id="editor-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-[#F7F3EB]"
                >
                  Редактор раундов и MP3
                </h1>
                <p className="text-xs text-[#B8AEA2]">
                  Переименовывайте категории, ответы и перетаскивайте локальные MP3/WAV прямо с ноутбука
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="studio-btn inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F3EB]/[0.06] border border-[#F7F3EB]/[0.1] text-[#B8AEA2] hover:text-[#F7F3EB] cursor-pointer"
              aria-label="Закрыть редактор"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-2 px-5 sm:px-7 py-3 bg-[#141118] border-b border-[#F7F3EB]/[0.07]">
            <button
              type="button"
              onClick={() => setActiveTab('rounds')}
              className={`studio-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
                activeTab === 'rounds'
                  ? 'bg-[#F5A623] text-[#110F14]'
                  : 'bg-[#F7F3EB]/[0.05] text-[#B8AEA2] hover:text-[#F7F3EB]'
              }`}
            >
              <Music className="w-4 h-4" aria-hidden="true" />
              Категории и свои MP3
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('teams')}
              className={`studio-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
                activeTab === 'teams'
                  ? 'bg-[#F5A623] text-[#110F14]'
                  : 'bg-[#F7F3EB]/[0.05] text-[#B8AEA2] hover:text-[#F7F3EB]'
              }`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              Команды ({teams.length})
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7">
            {activeTab === 'rounds' && activeCategory ? (
              <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5">
                {/* Category sidebar */}
                <div className="space-y-2">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C817A] px-1">
                    Выберите категорию
                  </p>
                  {categories.map((cat) => {
                    const customCount = cat.rounds.filter((r) => Boolean(r.customAudioUrl)).length;
                    const active = cat.id === activeCategory.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCatId(cat.id)}
                        className={`studio-btn w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-left border cursor-pointer ${
                          active
                            ? 'bg-[#241E2B] border-[#F5A623]/55 text-[#F7F3EB]'
                            : 'bg-[#141119] border-[#F7F3EB]/[0.07] text-[#B8AEA2] hover:text-[#F7F3EB] hover:border-[#F7F3EB]/[0.16]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <CategoryIcon
                            name={cat.icon}
                            className={`w-4 h-4 shrink-0 ${active ? 'text-[#F5A623]' : 'text-[#8C817A]'}`}
                          />
                          <span className="truncate text-sm font-medium">{cat.name}</span>
                        </span>
                        {customCount > 0 && (
                          <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#4EBA87]/20 text-[#79DFAF] shrink-0">
                            {customCount} MP3
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Category & Rounds editor */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#141119] border border-[#F7F3EB]/[0.08] p-4">
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-[#B8AEA2]">Название категории</span>
                      <input
                        type="text"
                        value={activeCategory.name}
                        onChange={(e) =>
                          onUpdateCategory(activeCategory.id, e.target.value, activeCategory.subtitle)
                        }
                        className="w-full rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.12] px-3.5 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-[#B8AEA2]">Подзаголовок</span>
                      <input
                        type="text"
                        value={activeCategory.subtitle}
                        onChange={(e) =>
                          onUpdateCategory(activeCategory.id, activeCategory.name, e.target.value)
                        }
                        className="w-full rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.12] px-3.5 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    {activeCategory.rounds.map((round) => {
                      const isDragging = dragOverRoundId === round.id;
                      return (
                        <div
                          key={round.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverRoundId(round.id);
                          }}
                          onDragLeave={() => setDragOverRoundId(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverRoundId(null);
                            handleFileList(round.id, e.dataTransfer.files);
                          }}
                          className={`rounded-2xl p-4 border transition-colors ${
                            isDragging
                              ? 'bg-[#282031] border-[#F5A623]'
                              : 'bg-[#141119] border-[#F7F3EB]/[0.08]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <span className="font-mono-num text-sm font-bold text-[#F5A623] bg-[#F5A623]/12 border border-[#F5A623]/30 rounded-lg px-2.5 py-1">
                              {round.points} баллов
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              {round.customAudioName ? (
                                <>
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#79DFAF] bg-[#4EBA87]/12 border border-[#4EBA87]/30 rounded-lg px-2.5 py-1 max-w-[220px] truncate">
                                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    {round.customAudioName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveAudio(round.id)}
                                    className="studio-btn inline-flex items-center gap-1 text-xs text-[#E05A74] hover:text-[#FF859D] px-2 py-1 rounded-lg hover:bg-[#E05A74]/10 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Убрать MP3
                                  </button>
                                </>
                              ) : (
                                <label className="studio-btn inline-flex items-center gap-1.5 rounded-lg bg-[#F7F3EB]/[0.07] hover:bg-[#F5A623]/20 border border-[#F7F3EB]/[0.12] hover:border-[#F5A623]/50 px-3 py-1.5 text-xs font-medium text-[#F7F3EB] cursor-pointer">
                                  <Upload className="w-3.5 h-3.5 text-[#F5A623]" aria-hidden="true" />
                                  Загрузить MP3 / WAV (или перетащить)
                                  <input
                                    type="file"
                                    accept="audio/*,.mp3,.wav,.ogg,.m4a"
                                    className="sr-only"
                                    onChange={(e) => {
                                      handleFileList(round.id, e.target.files);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_92px] gap-2.5">
                            <input
                              type="text"
                              value={round.title}
                              onChange={(e) => onUpdateRound(round.id, { title: e.target.value })}
                              placeholder="Название трека"
                              aria-label={`Название трека на ${round.points} баллов`}
                              className="rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.1] px-3 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={round.artist}
                              onChange={(e) => onUpdateRound(round.id, { artist: e.target.value })}
                              placeholder="Исполнитель / фильм"
                              aria-label={`Исполнитель трека на ${round.points} баллов`}
                              className="rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.1] px-3 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={round.year}
                              onChange={(e) => onUpdateRound(round.id, { year: e.target.value })}
                              placeholder="Год"
                              aria-label={`Год трека на ${round.points} баллов`}
                              className="font-mono-num rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.1] px-3 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Teams Tab */
              <div className="max-w-2xl mx-auto space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-[#F7F3EB]">Состав команд (от 2 до 4)</h2>
                    <p className="text-xs text-[#B8AEA2]">
                      Изменения сразу отображаются на табло большого экрана
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={teams.length >= 4}
                    onClick={onAddTeam}
                    className="studio-btn inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] hover:bg-[#FFBE4D] disabled:opacity-40 text-[#110F14] font-semibold px-3.5 py-2 text-sm cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Добавить команду
                  </button>
                </div>

                <div className="space-y-3">
                  {teams.map((team, idx) => (
                    <div
                      key={team.id}
                      className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#141119] border border-[#F7F3EB]/[0.08] p-4"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: team.accent }}
                      />
                      <input
                        type="text"
                        value={team.name}
                        onChange={(e) => onRenameTeam(team.id, e.target.value)}
                        aria-label={`Название команды ${idx + 1}`}
                        className="flex-1 min-w-[180px] rounded-xl bg-[#1D1824] border border-[#F7F3EB]/[0.12] px-3.5 py-2 text-sm text-[#F7F3EB] focus:border-[#F5A623] focus:outline-none"
                      />

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onAdjustTeamScore(team.id, -100)}
                          className="studio-btn rounded-lg bg-[#F7F3EB]/[0.06] hover:bg-[#F7F3EB]/[0.14] px-2.5 py-1.5 font-mono-num text-xs text-[#F7F3EB] cursor-pointer"
                        >
                          -100
                        </button>
                        <span className="font-mono-num text-base font-bold text-[#F5A623] min-w-[60px] text-center">
                          {team.score}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdjustTeamScore(team.id, 100)}
                          className="studio-btn rounded-lg bg-[#F7F3EB]/[0.06] hover:bg-[#F7F3EB]/[0.14] px-2.5 py-1.5 font-mono-num text-xs text-[#F7F3EB] cursor-pointer"
                        >
                          +100
                        </button>
                      </div>

                      {teams.length > 2 && (
                        <button
                          type="button"
                          onClick={() => onRemoveTeam(team.id)}
                          className="studio-btn inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#E05A74] hover:bg-[#E05A74]/12 cursor-pointer"
                          aria-label={`Удалить команду ${team.name}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-4 bg-[#141118] border-t border-[#F7F3EB]/[0.08]">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="studio-btn inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-[#B8AEA2] hover:text-[#FF859D] hover:bg-[#E05A74]/10 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Вернуть стандартные треки
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#FF859D]">Сбросить все правки и очки?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setConfirmReset(false);
                  }}
                  className="studio-btn rounded-lg bg-[#E05A74] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Да, сбросить
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="studio-btn rounded-lg bg-[#F7F3EB]/10 text-[#F7F3EB] px-3 py-1.5 text-xs cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="studio-btn inline-flex items-center gap-2 rounded-xl bg-[#F5A623] hover:bg-[#FFBE4D] text-[#110F14] font-semibold px-5 py-2.5 text-sm cursor-pointer ml-auto"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              Готово
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
