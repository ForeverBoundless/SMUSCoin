import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { cardLabel, cardName, isRed, type Card } from '../luck/rules/cards';
import './arcade.css';

/* The objects on an arcade table: cards, dice and seats. */

export function PlayingCard({ card, hidden = false }: { card: Card; hidden?: boolean }) {
  if (hidden) {
    return (
      <span className="card back enter" role="img" aria-label="Face-down card">
        <i aria-hidden>✦</i>
      </span>
    );
  }
  return (
    <span className={cn('card enter', isRed(card) && 'red')} role="img" aria-label={cardName(card)}>
      <b aria-hidden>{cardLabel(card)}</b>
      <i aria-hidden>{card.suit}</i>
    </span>
  );
}

export function CardSlots({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => <span key={i} className="card slot" aria-hidden />);
}

const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

export function Pips({ value }: { value: number }) {
  return (
    <span className="pips" aria-hidden>
      {(PIPS[value] ?? []).map((p) => (
        <i key={p} className={'p' + p} />
      ))}
    </span>
  );
}

/** A die you can tap to keep (Five Dice). `rolled` dice animate when they mount. */
export function DieButton({
  value,
  kept,
  choosing,
  rolled: fresh,
  ...rest
}: {
  value: number;
  kept: boolean;
  choosing: boolean;
  rolled: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const rolled = value > 0;
  return (
    <button
      type="button"
      className={cn('die', !rolled && 'blank', fresh && 'enter')}
      aria-pressed={choosing ? kept : undefined}
      aria-label={rolled ? `Die showing ${value}${kept ? ', kept' : ''}` : 'Die not rolled yet'}
      disabled={!choosing}
      {...rest}
    >
      <Pips value={value} />
      <small>{kept ? 'Keeping' : choosing ? 'Keep' : ''}</small>
    </button>
  );
}

/** A die that only shows a value (Craps). Give it a new key per roll to animate it. */
export function StaticDie({ value }: { value: number | null }) {
  return (
    <span
      className={cn('die static enter', !value && 'blank')}
      role="img"
      aria-label={value ? `Die showing ${value}` : 'Die not rolled yet'}
    >
      <Pips value={value ?? 0} />
    </span>
  );
}

export function Seat({
  label,
  total,
  winner,
  children,
}: {
  label: ReactNode;
  total?: ReactNode;
  winner?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn('seat', winner && 'winner')}>
      <div className="seat-label">
        <h3>{label}</h3>
        {total !== undefined && total !== '' && <span className="seat-total">{total}</span>}
      </div>
      <div className="cards">{children}</div>
    </div>
  );
}
