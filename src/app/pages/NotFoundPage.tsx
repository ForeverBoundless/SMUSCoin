import { ButtonLink } from '@/components/ui';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[55dvh] max-w-lg flex-col items-center justify-center gap-3 py-16 text-center">
      <p className="font-mono text-[11px] tracking-[0.13em] text-lime uppercase">404</p>
      <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="text-muted">That address does not match any SMUSCoin page.</p>
      <ButtonLink to="/" variant="primary" className="mt-3">
        Go home
      </ButtonLink>
    </div>
  );
}
