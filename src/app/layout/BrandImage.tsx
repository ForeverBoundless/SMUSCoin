import brandUrl from '@/assets/brand.png';
import { cn } from '@/lib/cn';

/** The SMUSCoin brand image, unchanged from the original site. */
export function BrandImage({ className, alt = '' }: { className?: string; alt?: string }) {
  return (
    <img
      src={brandUrl}
      alt={alt}
      width={1364}
      height={767}
      decoding="async"
      className={cn('shrink-0 border border-white/20 object-cover', className)}
    />
  );
}
