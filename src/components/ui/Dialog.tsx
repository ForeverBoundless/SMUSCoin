import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * A modal built on the native <dialog>: the browser traps focus, closes on
 * Escape and restores focus to the opener.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Use when the dialog renders its own heading. */
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy ?? (title ? titleId : undefined)}
      onClick={(event) => {
        // A click on the backdrop lands on the <dialog> element itself.
        if (event.target === ref.current) onClose();
      }}
      className={cn(
        'm-auto max-h-[90dvh] w-[calc(100%-24px)] overflow-auto rounded-card border border-line bg-surface p-0 text-ink shadow-pop',
        size === 'sm' ? 'max-w-[460px]' : size === 'lg' ? 'max-w-[680px]' : 'max-w-[560px]',
      )}
    >
      {open && (
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-2xl leading-tight font-bold tracking-[-0.045em] break-words">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className={cn(title || description ? 'mt-4' : '')}>{children}</div>
        </div>
      )}
    </dialog>
  );
}
