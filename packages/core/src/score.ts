import { PAY_MINTS, T } from './constants.ts';
import type { Pool, ScoredPool, ScoreParts, Warning } from './types.ts';
import { poolWarnings } from './warnings.ts';

const clamp = (x: number): number => Math.min(1, Math.max(0, x));
/** 0 at `lo`, 1 at `hi`, straight line on a log scale between. */
const logScale = (x: number, lo: number, hi: number): number => (x <= lo ? 0 : clamp(Math.log10(x / lo) / Math.log10(hi / lo)));
const round = (x: number): number => Math.round(x * 10) / 10;

export const isDirect = (p: Pool): boolean => PAY_MINTS.has(p.counter.address);
export const priceGap = (p: Pool, anchorPrice: number | null): number | null =>
  p.priceUsd && anchorPrice ? p.priceUsd / anchorPrice - 1 : null;

/**
 * Liquidity that is really usable: twice the smaller side, never more than shown.
 * A pool holding $1.7M of its own coin and $5 of USDC has a usable depth of $10.
 */
export function usableDepth(p: Pool): number {
  const shown = p.liquidityUsd ?? 0;
  return p.ownSideUsd === null || p.counterSideUsd === null ? shown : Math.min(shown, 2 * Math.min(p.ownSideUsd, p.counterSideUsd));
}

/**
 * The main pool: deepest SOL/USDC/USDT pool that real people traded in today.
 * With three or more active pools, one priced away from their median is skipped,
 * so a single large mispriced pool cannot become the reference.
 */
export function pickAnchor<P extends Pool>(pools: P[]): P {
  const byDepth = [...pools].sort((a, b) => usableDepth(b) - usableDepth(a));
  const priced = byDepth.filter((p) => p.priceUsd);
  const direct = priced.filter(isDirect);
  const active = direct.filter((p) => (p.wallets24h ?? 0) >= T.anchorMinWallets);
  if (active.length >= 3) {
    const prices = active.map((p) => p.priceUsd!).sort((a, b) => a - b);
    const median = prices[Math.floor(prices.length / 2)]!;
    const sane = active.find((p) => Math.abs(priceGap(p, median)!) < T.priceOffCaution);
    if (sane) return sane;
  }
  return active[0] ?? direct[0] ?? priced[0] ?? byDepth[0]!;
}

/** Points taken off for a warning that depth, age and price points do not already cover. */
function penaltyFor(w: Warning): number {
  if (w.code === 'PRICE_OFF') return w.severity === 'danger' ? 25 : 0;
  if (w.code === 'ONE_SIDED' || w.code === 'ODD_VOLUME' || w.code === 'FEW_WALLETS' || w.code === 'GHOST') return w.severity === 'danger' ? 15 : 7;
  return 0;
}

/** `comparable` is false when there is no second price to check against; the price points are then not earned. */
export function scorePool(p: Pool, anchorPrice: number | null, warnings: Warning[], comparable = true): ScoreParts {
  const liq = usableDepth(p);
  const gap = priceGap(p, anchorPrice);
  const depth = 45 * logScale(liq, 1_000, 1_000_000);
  // Volume beyond 10x the usable depth earns nothing: it is cheap to fake.
  const volume = 20 * logScale(Math.min(p.volume24hUsd ?? 0, liq * 10), 1_000, 1_000_000);
  const wallets = 10 * logScale(p.wallets24h ?? 0, 10, 1_000);
  const age = 10 * logScale(p.ageHours ?? 0, 1, 720);
  const price = gap === null || !comparable ? 0 : 15 * (1 - clamp((Math.abs(gap) - 0.01) / 0.04));
  const penalty = (isDirect(p) ? 0 : 20) + warnings.reduce((s, w) => s + penaltyFor(w), 0);
  return {
    depth: round(depth), volume: round(volume), wallets: round(wallets), age: round(age), price: round(price), penalty,
    total: Math.round(Math.max(0, depth + volume + wallets + age + price - penalty)),
  };
}

/** Scores every pool, best first. The thin-pool share check needs the winner, so it runs second. */
export function rankPools(pools: Pool[]): { ranked: ScoredPool[]; anchor: ScoredPool } {
  if (!pools.length) throw new Error('rankPools needs at least one pool');
  const { priceUsd: anchorPrice, address: anchorAddress } = pickAnchor(pools);
  const comparable = pools.filter((p) => p.priceUsd).length > 1;
  const ranked = pools
    .map((p) => {
      const warnings = poolWarnings(p, { anchorPrice, bestLiquidity: null });
      return { ...p, warnings, score: scorePool(p, anchorPrice, warnings, comparable) };
    })
    .sort((a, b) => b.score.total - a.score.total || usableDepth(b) - usableDepth(a));
  const bestLiquidity = ranked[0]!.liquidityUsd;
  for (const p of ranked.slice(1)) p.warnings = poolWarnings(p, { anchorPrice, bestLiquidity });
  return { ranked, anchor: ranked.find((p) => p.address === anchorAddress)! };
}
