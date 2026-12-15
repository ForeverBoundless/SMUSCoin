type ErrorLike = { message?: string; code?: string } | null | undefined;

/** Turn a Supabase or unknown error into an Error with a readable message. */
export function toError(error: unknown, fallback = 'The request failed.'): Error {
  if (error instanceof Error) return error;
  const e = error as ErrorLike;
  const wrapped = new Error(e?.message || fallback) as Error & { code?: string };
  if (e?.code) wrapped.code = e.code;
  return wrapped;
}

export function errorCode(error: unknown): string | undefined {
  return (error as ErrorLike)?.code;
}

export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  return (error as ErrorLike)?.message || fallback;
}

/** PostgREST could not find the function (the migration that adds it has not run). */
export function isMissingFunction(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'PGRST202' || code === '42883';
}

/** PostgREST could not find the marketplace tables (the marketplace migration has not run). */
export function isMissingNotesTable(error: unknown): boolean {
  return (
    errorCode(error) === 'PGRST205' ||
    /Could not find the table ['"]?public\.marketplace_listings['"]? in the schema cache/i.test(
      errorMessage(error, ''),
    )
  );
}
