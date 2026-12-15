import { createContext, useContext } from 'react';
import type { ListingRow } from '@/types/database';

export type NotesDialog =
  | { kind: 'detail'; listing: ListingRow }
  | { kind: 'form'; listing: ListingRow | null; assetId: string | null }
  | { kind: 'purchase'; listing: ListingRow }
  | { kind: 'offer'; listing: ListingRow }
  | null;

export type NotesActions = {
  openDialog: (dialog: NotesDialog) => void;
  /** Opens the sell form, or the sign-in card for visitors. */
  sellNotes: (listing?: ListingRow | null, assetId?: string | null) => void;
};

export const NotesContext = createContext<NotesActions | null>(null);

export function useNotesActions(): NotesActions {
  const value = useContext(NotesContext);
  if (!value) throw new Error('useNotesActions must be used inside the notes layout.');
  return value;
}
