import { STARTING_SB } from '@/lib/config';

const ITEMS = [
  {
    title: 'The price',
    body: 'It moves only when people trade. Buying pushes it up and selling pushes it down, and bigger orders move it more.',
  },
  {
    title: 'Trading',
    body: `New accounts start with ${STARTING_SB.toLocaleString('en-CA')} SmusBucks (SB). Spend them on SMUS, then sell when you like. Each trade has a 0.5% fee.`,
  },
  {
    title: 'Price protection',
    body: 'If someone else trades first and the price moves past your limit, your trade is cancelled and nothing is taken.',
  },
];

export function HowItWorks() {
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {ITEMS.map((item) => (
        <div key={item.title} className="rounded-lg border border-line bg-surface px-4 py-3.5">
          <dt className="font-semibold">{item.title}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-muted">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}
