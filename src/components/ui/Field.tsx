import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

export const controlClasses =
  'w-full min-w-0 min-h-11 rounded-md border border-line-strong bg-inset px-3 py-2.5 text-[15px] text-ink placeholder:text-faint focus:border-aqua focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aqua disabled:opacity-60';

/** A labelled form control with optional hint. `children` receives the control's id. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = hint || error ? id + '-hint' : undefined;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-[13.5px] font-semibold text-ink">
        {label}
      </label>
      {children({ id, describedBy: hintId })}
      {(hint || error) && (
        <p id={hintId} className={cn('text-xs leading-normal', error ? 'text-bad' : 'text-muted')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(controlClasses, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlClasses, 'resize-y leading-normal', className)} {...rest} />;
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(controlClasses, 'pr-8', className)} {...rest} />;
}

export function Checkbox({
  label,
  hint,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      <input id={id} type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-aqua" {...rest} />
      <label htmlFor={id} className="text-[13.5px] leading-snug font-semibold text-ink">
        {label}
        {hint && <span className="mt-0.5 block text-xs font-normal text-muted">{hint}</span>}
      </label>
    </div>
  );
}
