const LOCALE = 'en-CA';

export function num(value: unknown, digits = 2): string {
  return Number(value || 0).toLocaleString(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** "SB 1,234.56" */
export function sb(value: unknown, digits = 2): string {
  return 'SB ' + num(value, digits);
}

/** "SB 25" for whole amounts, "SB 25.50" otherwise (arcade stakes). */
export function sbCompact(value: unknown): string {
  const n = Number(value || 0);
  return 'SB ' + n.toLocaleString(LOCALE, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export function smus(value: unknown, digits = 4): string {
  return num(value, digits) + ' SMUS';
}

export type Tone = 'positive' | 'negative' | 'neutral';

export function toneOf(value: number, epsilon = 0.004): Tone {
  return value > epsilon ? 'positive' : value < -epsilon ? 'negative' : 'neutral';
}

/** "+SB 12.00", "−SB 3.40" or "SB 0.00". */
export function signedSb(value: number): string {
  const tone = toneOf(value);
  return (tone === 'positive' ? '+' : tone === 'negative' ? '−' : '') + sb(Math.abs(value));
}

export function shortTime(value: string | number | Date): string {
  return new Date(value).toLocaleString(LOCALE, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function longTime(value: string | number | Date): string {
  return new Date(value).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
}

export function clockTime(value: string | number | Date): string {
  return new Date(value).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

export function shortDate(value: string | number | Date): string {
  return new Date(value).toLocaleDateString(LOCALE);
}

export function fileSize(bytes: number): string {
  const n = Number(bytes || 0);
  if (n < 1024) return n + ' B';
  if (n < 1_048_576) return Math.round(n / 1024) + ' KB';
  return (n / 1_048_576).toFixed(1) + ' MB';
}

export function plural(n: number, word: string, many = word + 's'): string {
  return n + ' ' + (n === 1 ? word : many);
}
