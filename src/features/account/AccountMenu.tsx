import { ChevronDown, FileText, LogOut, Wallet } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { sb } from '@/lib/format';
import { useAuth } from '../auth/auth-context';
import { useProfile } from './useProfile';

/** The signed-in trader's button and menu in the header. */
export function AccountMenu() {
  const { signOut } = useAuth();
  const { handle, profile } = useProfile();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const location = useLocation();

  // Close whenever the page changes.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm text-ink hover:bg-hover focus-visible:bg-hover';

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-9 items-center gap-2 rounded-full border border-line bg-raised py-1 pr-2.5 pl-1 text-[13px] hover:border-line-strong"
      >
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-full bg-lime text-[13px] font-bold text-lime-ink"
        >
          {handle.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-[6.5rem] truncate sm:max-w-[9rem] font-semibold">{handle}</span>
        <ChevronDown aria-hidden className="size-4 text-muted" />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute right-0 z-40 mt-2 w-60 animate-enter rounded-lg border border-line-strong bg-surface p-1.5 shadow-pop"
        >
          <div className="border-b border-line px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-semibold">{handle}</p>
            <p className="font-mono text-[12px] text-lime">{profile ? sb(profile.cash_balance) : '…'}</p>
          </div>
          <ul className="pt-1.5">
            <li>
              <Link to="/portfolio" className={itemClass}>
                <Wallet aria-hidden className="size-4 text-muted" /> Portfolio
              </Link>
            </li>
            <li>
              <Link to="/notes/files" className={itemClass}>
                <FileText aria-hidden className="size-4 text-muted" /> My files
              </Link>
            </li>
            <li>
              <button
                type="button"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
              >
                <LogOut aria-hidden className="size-4 text-muted" /> Sign out
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
