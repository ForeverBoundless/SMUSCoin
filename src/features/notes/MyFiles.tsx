import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Button, Card, EmptyState, Notice, Skeleton, buttonClasses, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { SignInPrompt } from '@/features/auth/SignInPrompt';
import { errorMessage, isMissingNotesTable } from '@/lib/api/errors';
import { createDownloadUrl, isOpen } from '@/lib/api/notes';
import { fileSize, shortDate } from '@/lib/format';
import type { AssetFileRow } from '@/types/database';
import { useMyNotes } from './hooks';
import { fileCount } from './labels';
import { useNotesActions } from './notes-context';
import { SetupNotice } from './SetupNotice';

export function MyFiles() {
  const { user } = useAuth();
  const { sellNotes } = useNotesActions();
  const mine = useMyNotes(user?.id ?? null);
  const toast = useToast();
  const download = useMutation({ mutationFn: createDownloadUrl });

  if (!user) {
    return (
      <SignInPrompt title="Sign in to see your files">
        Notes you buy, swap for or upload show up here.
      </SignInPrompt>
    );
  }
  if (mine.isPending) {
    return (
      <div className="grid gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-card" />
        ))}
      </div>
    );
  }
  if (mine.isError) {
    return isMissingNotesTable(mine.error) ? (
      <SetupNotice />
    ) : (
      <Notice tone="error">{errorMessage(mine.error, 'Could not load your files.')}</Notice>
    );
  }

  const { assets, files, listings } = mine.data;
  if (!assets.length) {
    return (
      <EmptyState
        title="No files yet"
        action={
          <Link to="/notes" className={buttonClasses('primary')}>
            Browse notes
          </Link>
        }
      >
        Notes you buy, swap for or upload show up here to download.
      </EmptyState>
    );
  }

  const onSale = new Set(listings.filter(isOpen).map((l) => l.asset_id));

  async function fetchFile(file: AssetFileRow) {
    if (download.isPending) return;
    try {
      const url = await download.mutateAsync(file);
      window.location.assign(url);
    } catch (error) {
      toast.show(errorMessage(error, 'Could not download this file.'), 'error');
    }
  }

  return (
    <div className="grid gap-3">
      {assets.map((asset) => {
        const assetFiles = files.filter((f) => f.asset_id === asset.id);
        return (
          <Card as="article" key={asset.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[17px] font-semibold tracking-tight break-words">{asset.display_name}</h3>
                <p className="text-[13px] text-muted">
                  {fileCount(assetFiles.length)} · added {shortDate(asset.created_at)}
                </p>
              </div>
              {onSale.has(asset.id) ? (
                <Badge tone="good">On sale</Badge>
              ) : (
                <Button size="sm" variant="primary" onClick={() => sellNotes(null, asset.id)}>
                  Sell this
                </Button>
              )}
            </div>
            {assetFiles.length ? (
              <ul className="mt-3 grid gap-1.5">
                {assetFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-inset px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {file.file_name} <small className="text-faint">{fileSize(file.size_bytes)}</small>
                    </span>
                    <Button
                      size="sm"
                      icon={<Download aria-hidden className="size-4" />}
                      loading={download.isPending && download.variables?.id === file.id}
                      disabled={download.isPending}
                      onClick={() => fetchFile(file)}
                      aria-label={'Download ' + file.file_name}
                    >
                      Download
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-muted">No files attached.</p>
            )}
          </Card>
        );
      })}
    </div>
  );
}
