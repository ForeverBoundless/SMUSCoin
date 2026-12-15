import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Tone = 'info' | 'warn' | 'error' | 'success';

const tones: Record<Tone, { box: string; Icon: typeof Info }> = {
  info: { box: 'border-line-strong bg-raised text-muted', Icon: Info },
  warn: { box: 'border-warm/40 bg-warm/5 text-warm', Icon: AlertTriangle },
  error: { box: 'border-bad/40 bg-bad/5 text-bad', Icon: XCircle },
  success: { box: 'border-good/40 bg-good/5 text-good', Icon: CheckCircle2 },
};

/** An inline message. Errors are announced immediately; others politely. */
export function Notice({
  tone = 'info',
  title,
  children,
  className,
  action,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const { box, Icon } = tones[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-lg border px-4 py-3 text-sm leading-relaxed', box, className)}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-ink/85')}>{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
