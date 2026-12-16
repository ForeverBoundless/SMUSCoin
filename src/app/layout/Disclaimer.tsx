import { cn } from '@/lib/cn';

/** The standing disclaimer, kept from the original site. */
export function Disclaimer({ className }: { className?: string }) {
  return (
    <p className={cn('max-w-[78ch] text-[13px] leading-relaxed text-muted', className)}>
      SMUSCoin is a game, not a cryptocurrency. SMUS and SmusBucks exist only on this website and can’t be
      deposited, withdrawn or exchanged for money. They have no real-world value. This is an unofficial
      project, not affiliated with or endorsed by St. Michaels University School.
    </p>
  );
}
