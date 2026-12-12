import { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';

interface ResetConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmModal({ open, onCancel, onConfirm }: ResetConfirmModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="reset-modal-title"
      className="studio-dialog studio-dialog-sm"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
    >
      {open && (
        <div className="dialog-panel rounded-3xl bg-[#191520] border border-[#F7F3EB]/[0.12] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.75)] space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E05A74]/15 border border-[#E05A74]/30 text-[#FF859D]">
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 id="reset-modal-title" className="font-display text-lg font-bold text-[#F7F3EB]">
                Начать игру заново?
              </h1>
              <p className="text-sm text-[#B8AEA2] mt-1">
                Все открытые карточки снова станут активными, а очки команд обнулятся. Загруженные MP3 и названия сохранятся.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={onCancel}
              className="studio-btn rounded-xl bg-[#F7F3EB]/[0.07] hover:bg-[#F7F3EB]/[0.14] border border-[#F7F3EB]/[0.1] px-4 py-2.5 text-sm font-medium text-[#F7F3EB] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="studio-btn rounded-xl bg-[#E05A74] hover:bg-[#F06C86] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Сбросить партию
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
