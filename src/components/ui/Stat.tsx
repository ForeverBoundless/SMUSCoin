import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/format';

const toneClass: Record<Tone, string> = { positive: 'text-good', negative: 'text-bad', neutral: '' };

export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  className,
  size = 'md',
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5 rounded-lg bg-inset px-3.5 py-3', className)}>
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd
        className={cn(
          'font-mono font-medium break-words',
          size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-2xl' : 'text-[17px]',
          toneClass[tone],
        )}
      >
        {value}
      </dd>
      {hint && <dd className="text-[11.5px] leading-snug text-faint">{hint}</dd>}
    </div>
  );
}
