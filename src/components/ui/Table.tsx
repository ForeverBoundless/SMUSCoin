import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** On phones each row becomes a card: `main` and `end` share the first line, the rest follow. */
  mobile?: 'main' | 'end' | 'sub' | 'hidden';
  className?: string;
};

/**
 * A data table on wider screens; a compact list of two-line cards on phones,
 * so five columns never squeeze into a narrow screen.
 */
export function Table<T>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  rowClassName,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  rowClassName?: (row: T) => string | undefined;
}) {
  return (
    <div className="min-w-0">
      <table className="hidden w-full border-collapse text-left sm:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.header}
                scope="col"
                className={cn(
                  'px-2 py-1.5 text-xs font-medium text-muted',
                  c.align === 'right' && 'text-right',
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="border-t border-line px-2 py-8 text-center text-sm text-muted"
              >
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className={rowClassName?.(row)}>
                {columns.map((c) => (
                  <td
                    key={c.header}
                    className={cn(
                      'border-t border-line px-2 py-2.5 font-mono text-[13px]',
                      c.align === 'right' && 'text-right',
                      c.className,
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <ul className="sm:hidden" aria-label={caption}>
        {rows.length === 0 ? (
          <li className="border-t border-line py-8 text-center text-sm text-muted">{empty}</li>
        ) : (
          rows.map((row) => {
            const pick = (slot: Column<T>['mobile']) => columns.filter((c) => (c.mobile ?? 'sub') === slot);
            return (
              <li
                key={rowKey(row)}
                className={cn(
                  'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-t border-line py-2.5',
                  rowClassName?.(row),
                )}
              >
                <div className="min-w-0 font-mono text-[13px] break-words">
                  {pick('main').map((c) => (
                    <span key={c.header} className={c.className}>
                      {c.cell(row)}
                    </span>
                  ))}
                </div>
                <div className="text-right font-mono text-[13px]">
                  {pick('end').map((c) => (
                    <span key={c.header} className={c.className}>
                      {c.cell(row)}
                    </span>
                  ))}
                </div>
                <div className="col-span-2 flex flex-wrap gap-x-3 font-mono text-xs text-muted">
                  {pick('sub').map((c) => (
                    <span key={c.header} className={c.className}>
                      <span className="sr-only">{c.header}: </span>
                      {c.cell(row)}
                    </span>
                  ))}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
