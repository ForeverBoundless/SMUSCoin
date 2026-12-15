import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';

export type TabItem<T extends string> = { id: T; label: ReactNode; hint?: ReactNode; badge?: ReactNode };

const tabClass = (active: boolean) =>
  cn(
    'flex min-w-max flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-2.5 text-center transition-colors',
    active
      ? 'border-aqua bg-linear-160 from-hover to-[#17323b] shadow-[inset_0_0_0_1px_var(--color-aqua)]'
      : 'border-line bg-surface hover:border-violet/55',
  );

function TabBody({ label, hint, badge }: { label: ReactNode; hint?: ReactNode; badge?: ReactNode }) {
  return (
    <>
      <span className="flex items-center gap-1.5 text-[14px] font-semibold whitespace-nowrap sm:text-[15px]">
        {label}
        {badge}
      </span>
      {hint && <small className="hidden text-[11.5px] text-muted sm:block">{hint}</small>}
    </>
  );
}

/** In-page tabs with arrow-key navigation (WAI-ARIA tabs pattern). */
export function Tabs<T extends string>({
  label,
  items,
  value,
  onChange,
  idPrefix,
}: {
  label: string;
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  idPrefix: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + items.length) % items.length;
    refs.current[next]?.focus();
    onChange(items[next]!.id);
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-2">
      {items.map((item, i) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${idPrefix}-tab-${item.id}`}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={tabClass(active)}
          >
            <TabBody {...item} />
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idPrefix, id, children }: { idPrefix: string; id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${id}`} aria-labelledby={`${idPrefix}-tab-${id}`}>
      {children}
    </div>
  );
}

/** Tabs that are routes: each is a link, so sections can be bookmarked. */
export function NavTabs({
  label,
  items,
}: {
  label: string;
  items: readonly { to: string; label: ReactNode; hint?: ReactNode; badge?: ReactNode; end?: boolean }[];
}) {
  return (
    <nav aria-label={label} className="flex gap-2">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => tabClass(isActive)}>
          <TabBody label={item.label} hint={item.hint} badge={item.badge} />
        </NavLink>
      ))}
    </nav>
  );
}
