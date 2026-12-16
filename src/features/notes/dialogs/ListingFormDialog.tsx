import { useMutation } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button, Checkbox, Dialog, Field, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { errorMessage } from '@/lib/api/errors';
import { isOpen, removeAssetFile, saveListing, type SaveListingInput } from '@/lib/api/notes';
import { cn } from '@/lib/cn';
import {
  COURSE_MAX_LENGTH,
  NOTES_CATEGORY,
  cleanCourse,
  courseFromTags,
  isNotesCategory,
  plainTags,
  tagsWithCourse,
} from '@/lib/course';
import { fileSize } from '@/lib/format';
import type { AssetFileRow, ListingRow } from '@/types/database';
import { useMyNotes, useRefreshNotes } from '../hooks';
import { OWN_WORK_CONFIRMATION } from '../labels';
import type { NotesDialog } from '../notes-context';

const CATEGORY_SUGGESTIONS = [NOTES_CATEGORY, 'Study guide', 'Flashcards', 'Summary', 'Other'];

type Message = { text: string; error: boolean } | null;

function ListingForm({
  listing,
  initialAssetId,
  onClose,
}: {
  listing: ListingRow | null;
  initialAssetId: string | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { profile, handle } = useProfile();
  const mine = useMyNotes(user?.id ?? null);
  const refresh = useRefreshNotes();
  const toast = useToast();
  const navigate = useNavigate();
  const ids = useId();
  const moreRef = useRef<HTMLDetailsElement>(null);

  const startingAsset = mine.data?.assets.find((a) => a.id === initialAssetId);
  const [title, setTitle] = useState(listing?.title ?? startingAsset?.display_name ?? '');
  const [description, setDescription] = useState(listing?.description ?? '');
  const [category, setCategory] = useState(listing ? listing.category || 'Other' : NOTES_CATEGORY);
  const [course, setCourse] = useState(courseFromTags(listing?.tags));
  const [price, setPrice] = useState(listing ? String(listing.price_sb) : initialAssetId ? '50' : '');
  const [tags, setTags] = useState(plainTags(listing?.tags).join(', '));
  const [imageUrl, setImageUrl] = useState(listing?.image_url ?? '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [allowTrade, setAllowTrade] = useState(Boolean(listing?.allow_trade));
  const [ownWork, setOwnWork] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  // The item being sold. Set as soon as a new one is created, so a retry reuses it.
  const [assetId, setAssetId] = useState<string | null>(listing?.asset_id ?? initialAssetId ?? null);
  const [createdName, setCreatedName] = useState<string | null>(null);
  // Bumped to clear the file pickers once their files are uploaded.
  const [inputGeneration, setInputGeneration] = useState(0);

  const save = useMutation({ mutationFn: saveListing });
  const remove = useMutation({ mutationFn: removeAssetFile });

  const files: AssetFileRow[] = assetId ? (mine.data?.files.filter((f) => f.asset_id === assetId) ?? []) : [];
  const onSale = Boolean(assetId && mine.data?.listings.some((l) => l.asset_id === assetId && isOpen(l)));
  const keepLast = onSale && files.length === 1;
  const courseRequired = isNotesCategory(category);
  const editing = Boolean(listing);

  async function removeFile(file: AssetFileRow) {
    if (remove.isPending || !user) return;
    if (keepLast) {
      setMessage({ text: 'Take this off sale before removing its last file.', error: true });
      return;
    }
    try {
      const result = await remove.mutateAsync(file);
      if (result.storageCleanupFailed) {
        toast.show(
          'File detached from the item, but storage cleanup failed. Contact the site maintainer.',
          'error',
        );
      } else {
        setMessage({ text: 'File removed.', error: false });
      }
      await refresh(user.id);
    } catch (error) {
      setMessage({
        text: errorMessage(
          error,
          'Could not remove this file. Take the listing off sale before removing its last file.',
        ),
        error: true,
      });
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !profile || save.isPending) return;
    const cleanedCourse = cleanCourse(course);
    if (courseRequired && !cleanedCourse) {
      setMessage({ text: 'Add the course these notes are for.', error: true });
      return;
    }
    if (assetId && files.length === 0 && newFiles.length === 0) {
      setMessage({ text: 'Choose at least one file to sell.', error: true });
      return;
    }
    if (!ownWork) {
      setMessage({ text: 'Confirm that these are your own notes before publishing.', error: true });
      return;
    }
    const input: SaveListingInput = {
      userId: user.id,
      sellerHandle: profile.handle || handle || 'trader',
      existing: listing,
      assetId,
      assetName: mine.data?.assets.find((a) => a.id === assetId)?.display_name ?? createdName,
      title,
      description,
      category: category.trim() || 'Other',
      tags: tagsWithCourse(
        cleanedCourse,
        tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      ),
      price: Number(price),
      allowTrade,
      imageUrl,
      imageFile,
      newFiles,
      onAssetCreated: (id) => {
        setAssetId(id);
        setCreatedName(title.trim());
      },
      onFilesUploaded: () => {
        // The files are attached to the item now; a retry must not upload them again.
        setNewFiles([]);
        setInputGeneration((n) => n + 1);
      },
      onImageUploaded: (url) => {
        setImageUrl(url);
        setImageFile(null);
        setInputGeneration((n) => n + 1);
      },
    };
    setMessage(null);
    try {
      await save.mutateAsync(input);
      onClose();
      toast.show(editing ? 'Changes saved.' : 'Listing published.');
      navigate('/notes/listings');
      void refresh(user.id);
    } catch (error) {
      setMessage({ text: errorMessage(error, 'Could not save this listing.'), error: true });
      void refresh(user.id);
    }
  }

  return (
    <form
      onSubmit={submit}
      onInvalidCapture={(event) => {
        // A bad value inside "More options" must be visible for the browser to point at it.
        if (moreRef.current?.contains(event.target as Node)) moreRef.current.open = true;
      }}
      className="grid gap-4"
    >
      {files.length > 0 && (
        <div className="rounded-lg border border-line bg-inset p-3">
          <p className="mb-2 text-[13.5px] font-semibold">Files in these notes</p>
          <ul className="grid gap-1.5">
            {files.map((file) => (
              <li key={file.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  {file.file_name} <small className="text-faint">{fileSize(file.size_bytes)}</small>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => removeFile(file)}
                  disabled={keepLast || remove.isPending}
                  aria-label={'Remove ' + file.file_name}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          {keepLast && (
            <p className="mt-2 text-xs text-muted">
              Notes on sale need at least one file. Add another before removing this one.
            </p>
          )}
        </div>
      )}

      <Field
        label={files.length ? 'Add more files (optional)' : 'Files to sell'}
        hint="PDFs, documents or images of your notes. Up to 50 MB each. You can pick more than one."
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            key={'files-' + inputGeneration}
            type="file"
            multiple
            required={!assetId}
            onChange={(e) => setNewFiles(Array.from(e.target.files ?? []))}
            className="file:mr-3 file:rounded-md file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-ink"
          />
        )}
      </Field>

      <Field label="Title">
        {({ id }) => (
          <Input
            id={id}
            required
            maxLength={120}
            placeholder="Unit 3 summary: chemical reactions"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={courseRequired ? 'Course' : 'Course (optional)'}
          hint="The class these notes are for, e.g. Chemistry 11."
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              required={courseRequired}
              maxLength={COURSE_MAX_LENGTH}
              placeholder="Chemistry 11"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
            />
          )}
        </Field>
        <Field label="Price in SB">
          {({ id }) => (
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              placeholder="100"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          )}
        </Field>
      </div>

      <Field label="Description">
        {({ id }) => (
          <Textarea
            id={id}
            rows={4}
            maxLength={12000}
            required
            placeholder="What’s inside, which units it covers, and the file format."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>

      <Field label="Cover picture (optional)" hint="Shown to everyone. Up to 10 MB.">
        {({ id, describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            key={'cover-' + inputGeneration}
            type="file"
            accept="image/*"
            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
            className="file:mr-3 file:rounded-md file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-ink"
          />
        )}
      </Field>

      <details ref={moreRef} className="group rounded-lg border border-line px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-[13.5px] font-semibold text-aqua [&::-webkit-details-marker]:hidden">
          More options
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 grid gap-4">
          <Field
            label="Category"
            hint="Most listings are Notes. Change it for study guides, flashcards and so on."
          >
            {({ id, describedBy }) => (
              <>
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  required
                  maxLength={60}
                  list={ids + '-categories'}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <datalist id={ids + '-categories'}>
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Cover picture web address" hint="Use this instead of uploading a picture.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="url"
                placeholder="https://"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
            )}
          </Field>
          <Field label="Tags" hint="Separate tags with commas.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                maxLength={300}
                placeholder="PDF, unit 3, exam review"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            )}
          </Field>
        </div>
      </details>

      <Checkbox
        checked={allowTrade}
        onChange={(e) => setAllowTrade(e.target.checked)}
        label="Let people offer a swap"
        hint="They can offer one of their files for this one. You decide whether to accept."
      />

      <div className="rounded-lg border border-lime/35 bg-lime/5 p-3.5">
        <Checkbox
          required
          checked={ownWork}
          onChange={(e) => setOwnWork(e.target.checked)}
          label={OWN_WORK_CONFIRMATION}
        />
      </div>

      <p role="status" className={cn('min-h-5 text-[13.5px]', message?.error ? 'text-bad' : 'text-good')}>
        {message?.text}
      </p>
      <Button type="submit" variant="primary" block size="lg" loading={save.isPending} disabled={!profile}>
        {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Publish listing'}
      </Button>
    </form>
  );
}

/** Waits for the user's items, so a form for an existing item starts with its name. */
function ListingFormLoader(props: {
  listing: ListingRow | null;
  initialAssetId: string | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const mine = useMyNotes(user?.id ?? null);
  if (mine.isPending) return <Skeleton className="h-64 w-full" />;
  return <ListingForm {...props} />;
}

export function ListingFormDialog({ dialog, onClose }: { dialog: NotesDialog; onClose: () => void }) {
  const form = dialog?.kind === 'form' ? dialog : null;
  return (
    <Dialog
      open={Boolean(form)}
      onClose={onClose}
      title={form?.listing ? 'Edit listing' : 'Sell notes'}
      description="Your files stay private until someone buys or swaps for them. After that they belong to the new owner and you can’t download them."
    >
      {form && <ListingFormLoader listing={form.listing} initialAssetId={form.assetId} onClose={onClose} />}
    </Dialog>
  );
}
