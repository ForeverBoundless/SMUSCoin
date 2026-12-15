import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-[filter,background-color,border-color] select-none disabled:cursor-not-allowed disabled:opacity-45';

const variants: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-linear-105 from-violet to-aqua text-accent-ink hover:brightness-110 disabled:hover:brightness-100',
  secondary: 'border border-line-strong bg-raised text-ink hover:bg-hover disabled:hover:bg-raised',
  ghost: 'border border-transparent text-muted hover:bg-raised hover:text-ink disabled:hover:bg-transparent',
  danger: 'border border-bad/40 bg-transparent text-bad hover:bg-bad/10 disabled:hover:bg-transparent',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-[13px]',
  md: 'min-h-11 px-4.5 text-[15px]',
  lg: 'min-h-13 px-6 text-base',
};

export function buttonClasses(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}
