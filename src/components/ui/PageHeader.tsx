import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-6 pb-5 sm:pt-8">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 font-mono text-[11px] tracking-[0.13em] text-lime uppercase">{eyebrow}</p>
        )}
        <h1 className="text-[clamp(28px,5vw,40px)] leading-tight font-bold tracking-[-0.05em]">{title}</h1>
        {description && <p className="mt-1 max-w-[62ch] text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
