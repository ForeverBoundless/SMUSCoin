import type { TradeSide } from '@/types/database';

export function SideLabel({ side }: { side: TradeSide }) {
  return side === 'buy' ? (
    <span className="font-semibold text-good">Bought</span>
  ) : (
    <span className="font-semibold text-bad">Sold</span>
  );
}
