const trim = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** $1.27M, $173K, $828, $0.42 */
export function usd(n: number): string {
  const a = Math.abs(n);
  if (a >= 999_500_000) return `$${trim((n / 1e9).toFixed(2))}B`;
  if (a >= 999_500) return `$${trim((n / 1e6).toFixed(2))}M`;
  if (a >= 10_000) return `$${Math.round(n / 1e3)}K`;
  if (a >= 1_000) return `$${trim((n / 1e3).toFixed(1))}K`;
  if (a >= 1) return `$${Math.round(n)}`;
  return a === 0 ? '$0' : 'under $1';
}

/** Token price with three significant digits and no exponent. */
export function price(n: number): string {
  if (n >= 1) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  if (n <= 0) return '$0';
  const digits = Math.min(18, 2 - Math.floor(Math.log10(n)));
  return `$${trim(n.toFixed(digits))}`;
}

export const count = (n: number): string => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`): string => `${count(n)} ${n === 1 ? one : many}`;
export const pct = (n: number): string => (n > 99 && n < 100) ? 'over 99%' : `${trim(n.toFixed(Math.abs(n) >= 10 ? 0 : 1))}%`;
export const times = (n: number): string => (n > 1_000 ? 'over 1,000x' : `${Math.round(n)}x`);

export function age(hours: number): string {
  if (hours < 1) return plural(Math.max(1, Math.round(hours * 60)), 'minute');
  if (hours < 48) return plural(Math.floor(hours), 'hour');
  const days = Math.floor(hours / 24);
  if (days < 60) return plural(days, 'day');
  if (days < 730) return plural(Math.floor(days / 30.44), 'month');
  return plural(Math.floor(days / 365.25), 'year');
}

export const shortMint = (m: string): string => `${m.slice(0, 4)}…${m.slice(-4)}`;
