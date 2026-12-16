import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* Big table buttons and pick-one choices, sized for thumbs. */

export type TableAction = {
  label: string;
  hint?: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

export function TableButton({
  label,
  hint,
  primary,
  className,
  ...rest
}: { label: string; hint?: string; primary?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      data-primary={primary || undefined}
      className={cn(
        'flex min-h-[54px] flex-[0_1_240px] flex-col items-center justify-center gap-px rounded-[13px] border px-4.5 py-2 transition-[filter] hover:enabled:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 max-sm:flex-[1_1_140px]',
        primary
          ? 'border-transparent bg-linear-105 from-violet to-aqua text-accent-ink'
          : 'border-line-strong bg-raised text-ink',
        className,
      )}
      {...rest}
    >
      <span className="text-base leading-snug font-bold">{label}</span>
      {hint && <small className="text-xs leading-snug opacity-75">{hint}</small>}
    </button>
  );
}

export function TableButtons({ actions }: { actions: TableAction[] }) {
  return (
    <div className="flex w-full flex-wrap justify-center gap-2.5">
      {actions.map(({ onClick, ...action }, i) => (
        // Keyed by position so the button under the cursor keeps focus when its label changes.
        <TableButton key={i} {...action} onClick={onClick} />
      ))}
    </div>
  );
}

export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-full max-w-[490px] justify-center gap-2">
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-h-11 flex-1 flex-col items-center justify-center gap-px rounded-md border px-2 py-1.5',
              pressed
                ? 'border-violet bg-violet/17 shadow-[inset_0_0_0_1px_var(--color-violet)]'
                : 'border-line',
            )}
          >
            <span className="text-sm font-semibold">{option.label}</span>
            {option.hint && <small className="text-[11.5px] text-muted">{option.hint}</small>}
          </button>
        );
      })}
    </div>
  );
}
