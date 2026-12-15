import { Spinner } from '@/components/ui';

/** Shown while a page's code loads. */
export function PageFallback() {
  return (
    <div className="grid min-h-[50dvh] place-items-center" role="status">
      <Spinner className="size-6 text-aqua" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
