import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A styled <details>: keyboard and screen-reader support come from the browser. */
export function Disclosure({
  summary,
  children,
  className,
  defaultOpen,
}: {
  summary: ReactNode;
  children: ReactNode;
  className?: string;
  defaultOpen?: boolean;
}) {
  return (
    <details className={cn('group', className)} open={defaultOpen}>
      <summary className="inline-flex list-none items-center gap-1 rounded-sm text-[13px] text-aqua [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDown aria-hidden className="size-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-2.5">{children}</div>
    </details>
  );
}
