import { cn } from '@/lib/cn';

export type SegmentOption<T extends string> = { value: T; label: string; hint?: string };

/** A row of mutually exclusive buttons (aria-pressed), e.g. Buy / Sell or a chart range. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  className,
  disabled,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex gap-0.5 rounded-lg border border-line p-[3px]', className)}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex flex-1 flex-col items-center justify-center rounded-[9px] font-semibold transition-colors disabled:opacity-50',
              size === 'sm' ? 'min-h-8 min-w-10 px-2.5 text-[12.5px]' : 'min-h-11 px-3 text-sm',
              on
                ? 'bg-hover text-white shadow-[inset_0_0_0_1px_var(--color-aqua)]'
                : 'text-muted hover:text-ink',
            )}
          >
            <span>{option.label}</span>
            {option.hint && <small className="text-[11.5px] font-normal text-muted">{option.hint}</small>}
          </button>
        );
      })}
    </div>
  );
}
