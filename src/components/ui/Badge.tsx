import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'good' | 'warm' | 'bad' | 'lime' | 'violet' | 'aqua';

const tones: Record<BadgeTone, string> = {
  neutral: 'border-line text-muted',
  good: 'border-good/40 text-good',
  warm: 'border-warm/40 text-warm',
  bad: 'border-bad/40 text-bad',
  lime: 'border-transparent bg-lime text-lime-ink',
  violet: 'border-transparent bg-violet text-accent-ink',
  aqua: 'border-aqua/40 text-aqua',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs leading-5 font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
