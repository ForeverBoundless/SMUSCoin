import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button, ButtonLink } from '@/components/ui';

/** Shown when a page fails to load or crashes while rendering. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const chunkFailed =
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed/i.test(error.message);
  if (!notFound) console.error(error);

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-lg flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <p className="font-mono text-[11px] tracking-[0.13em] text-lime uppercase">
        {notFound ? '404' : 'Something broke'}
      </p>
      <h1 className="text-3xl font-bold tracking-tight">
        {notFound ? 'Page not found' : 'This page could not load'}
      </h1>
      <p className="text-muted">
        {notFound
          ? 'That address does not match any SMUSCoin page.'
          : chunkFailed
            ? 'SMUSCoin was probably updated while this tab was open. Reload to get the new version.'
            : 'An unexpected error stopped this page. Your balances and trades are safe on the server.'}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        {!notFound && (
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        )}
        <ButtonLink to="/">Go home</ButtonLink>
      </div>
    </div>
  );
}
