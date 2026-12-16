import { isMissingFunction } from './errors';

/*
 * Some optional RPCs (the server-ranked leaderboard and 24-hour stats) are not
 * installed on every database. After the first "function not found" reply the
 * app stops asking for the rest of the visit and uses its fallback query.
 */
const missing = new Set<string>();

export function rpcAvailable(name: string): boolean {
  return !missing.has(name);
}

export function noteRpcFailure(name: string, error: unknown): void {
  if (isMissingFunction(error)) missing.add(name);
  else console.warn(`${name} failed; using the fallback query.`, error);
}

/** Read every row of a query, 500 at a time, past the PostgREST row cap. */
export async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 500,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await page(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}
