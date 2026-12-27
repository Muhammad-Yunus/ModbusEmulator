import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Remove',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const headerBg = tone === 'danger' ? '#FF8E8E' : '#F7CB46';
  const confirmBg = tone === 'danger' ? '#FF8E8E' : '#F7CB46';

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      <div className="fixed inset-0" aria-hidden="true" onClick={onCancel} />
      <div className="nb-panel relative z-10 w-full max-w-[390px] overflow-hidden rounded-[12px] bg-white">
        <div
          className="flex items-center justify-between border-b-[3px] border-black px-4 py-3"
          style={{ backgroundColor: headerBg }}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md border-2 border-black bg-white">
              <AlertTriangle className="h-4.5 w-4.5 stroke-[2.6] text-black" />
            </span>
            <h3 id="confirm-dialog-title" className="font-display text-[16px] leading-tight text-black">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="nb-btn flex h-7 w-7 items-center justify-center bg-white"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="space-y-4 bg-white p-4">
          <p id="confirm-dialog-desc" className="text-[13px] font-bold leading-relaxed text-black/85">
            {message}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="nb-btn bg-white px-4 py-1.5 text-[12px] font-extrabold uppercase"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              autoFocus
              className="nb-btn px-4 py-1.5 text-[12px] font-extrabold uppercase"
              style={{ backgroundColor: confirmBg }}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
