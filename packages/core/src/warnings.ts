import { CURVE_DEXES, PAY_MINTS, T } from './constants.ts';
import type { Candidate, ChainMint, Pool, Severity, TokenInfo, Warning } from './types.ts';
import { age, count, pct, plural, shortMint, times, usd } from './units.ts';

const RANK: Record<Severity, number> = { danger: 0, caution: 1, info: 2 };
export const bySeverity = (a: Warning, b: Warning): number => RANK[a.severity] - RANK[b.severity];

/** Warnings for one pool. A value the API did not return never triggers a warning. */
export function poolWarnings(p: Pool, ctx: { anchorPrice: number | null; bestLiquidity: number | null }): Warning[] {
  const out: Warning[] = [];
  const { liquidityUsd: liq, volume24hUsd: vol, trades24h: trades, wallets24h: wallets, ageHours } = p;

  if (p.priceUsd && ctx.anchorPrice) {
    const gap = p.priceUsd / ctx.anchorPrice - 1;
    const off = Math.abs(gap);
    if (off >= T.priceOffCaution) {
      const size = gap > 1 ? `${(gap + 1).toFixed(1)}x the main pool` : `${pct(off * 100)} ${gap > 0 ? 'above' : 'below'} the main pool`;
      out.push({
        code: 'PRICE_OFF', severity: off >= T.priceOffDanger ? 'danger' : 'caution', title: 'Price is off',
        line: `Price is ${size}. ${gap > 0 ? 'You would overpay here.' : 'It may be stale or a fake pool.'}`,
      });
    }
  }
  const curve = CURVE_DEXES.has(p.dexId);
  if (p.ownSideUsd !== null && p.counterSideUsd !== null && liq !== null && (curve || liq >= T.thinUsd)) {
    const cash = p.counterSideUsd;
    const share = cash / (p.ownSideUsd + cash);
    if (share < T.oneSidedCaution) {
      const danger = share < T.oneSidedDanger && !curve;
      out.push({
        code: 'ONE_SIDED', severity: danger ? 'danger' : 'caution', title: danger ? 'Hollow pool' : 'Little cash inside',
        line: danger
          ? `Shows ${usd(liq)}, but only ${usd(cash)} of that is ${p.counter.symbol}. The rest is the coin itself, so there is almost nothing to sell into.`
          : `Only ${usd(cash)} of ${p.counter.symbol} is in this pool${curve ? ' so far' : ''}. That is the most all sellers together can take out.`,
      });
    }
  }
  if (liq !== null && vol !== null && vol >= T.volMinUsd && vol >= liq * T.volLiqCaution) {
    const danger = vol >= liq * T.volLiqDanger;
    const drained = danger && liq < T.thinUsd;
    out.push({
      code: 'ODD_VOLUME', severity: danger ? 'danger' : 'caution', title: drained ? 'Liquidity almost gone' : 'Odd volume',
      line: drained
        ? `${usd(vol)} traded in 24h but only ${usd(liq)} is left in the pool. You may not be able to sell.`
        : `${usd(vol)} traded in 24h on ${usd(liq)} of liquidity (${times(vol / liq)}). Can be bots or fake volume.`,
    });
  }
  if (liq !== null && wallets !== null && liq >= T.ghostMinUsd && wallets < T.ghostWallets && (ageHours ?? 0) >= T.ghostMinAgeHours) {
    out.push({
      code: 'GHOST', severity: liq >= T.ghostDangerUsd && wallets < T.ghostDangerWallets ? 'danger' : 'caution', title: 'Ghost pool',
      line: `Shows ${usd(liq)} of liquidity, but ${wallets === 0 ? 'nobody' : `only ${plural(wallets, 'wallet')}`} traded in 24h.`,
    });
  }
  if (trades !== null && wallets !== null && wallets > 0 && trades >= T.tradesPerWalletMinTrades && trades / wallets >= T.tradesPerWalletCaution) {
    out.push({
      code: 'FEW_WALLETS', severity: trades / wallets >= T.tradesPerWalletDanger ? 'danger' : 'caution', title: 'Few real traders',
      line: `${count(trades)} trades came from just ${plural(wallets, 'wallet')}. Often bots, so real interest may be lower than it looks.`,
    });
  }
  if (liq !== null && liq < T.thinUsd) {
    out.push({
      code: 'THIN', severity: liq < T.thinDangerUsd ? 'danger' : 'caution', title: 'Thin pool',
      line: `Only ${usd(liq)} of liquidity. Even a small trade moves the price against you.`,
    });
  } else if (liq !== null && ctx.bestLiquidity && liq < ctx.bestLiquidity * T.thinShareOfBest) {
    out.push({
      code: 'THIN', severity: 'caution', title: 'Thin pool',
      line: `${usd(liq)} of liquidity, just ${pct((liq / ctx.bestLiquidity) * 100)} of the best pool.`,
    });
  }
  if (ageHours !== null && ageHours < T.newPoolHours) {
    out.push({ code: 'NEW_POOL', severity: 'caution', title: 'Brand new', line: `Pool is only ${age(ageHours)} old. No track record yet.` });
  }
  if (!PAY_MINTS.has(p.counter.address)) {
    out.push(p.side === 'quote'
      ? { code: 'OTHER_COIN', severity: 'info', title: "Another coin's pool", line: `This pool is for trading ${p.counter.symbol}. Your coin is only the payment side.` }
      : { code: 'ODD_PAIR', severity: 'info', title: 'Unusual pair', line: `Paired with ${p.counter.symbol}, not SOL or USDC, so most people need an extra swap.` });
  }
  return out.sort(bySeverity);
}

/** The on-chain value wins when we have it; CoinGecko's value fills in otherwise. */
export function authorities(t: TokenInfo, chain: ChainMint | null): { mint: boolean | null; freeze: boolean | null } {
  return { mint: chain ? chain.mintAuthorityOn : t.mintAuthorityOn, freeze: chain ? chain.freezeAuthorityOn : t.freezeAuthorityOn };
}

export function tokenWarnings(t: TokenInfo, chain: ChainMint | null, twin: Candidate | null): Warning[] {
  const out: Warning[] = [];
  // Official coins such as USDC keep these switches on by design, so a CoinGecko listing lowers the level.
  const power: Severity = t.coingeckoId ? 'caution' : 'danger';
  const { mint, freeze } = authorities(t, chain);
  if (t.honeypot) out.push({ code: 'HONEYPOT', severity: 'danger', title: 'Honeypot', line: 'CoinGecko flags this coin as a honeypot: you may be able to buy but not sell.' });
  if (twin) {
    out.push({
      code: 'COPYCAT', severity: 'caution', title: 'Not the listed coin',
      line: `CoinGecko lists a different ${twin.symbol} (${shortMint(twin.address)}). This one only shares the name.`,
    });
  }
  if (freeze) out.push({ code: 'FREEZE_ON', severity: power, title: 'Can be frozen', line: 'The freeze authority is still active. Its holder can lock your coins so you cannot sell.' });
  if (mint) out.push({ code: 'MINT_ON', severity: power, title: 'More can be minted', line: 'The mint authority is still active. Its holder can print more coins and sink the price.' });
  if (chain?.permanentDelegate) out.push({ code: 'DELEGATE', severity: power, title: 'Coins can be taken', line: 'A permanent delegate is set. It can move or burn coins in any wallet.' });
  if (chain && chain.transferFeeBps > 0) {
    out.push({
      code: 'TRANSFER_FEE', severity: chain.transferFeeBps >= T.transferFeeDangerBps ? 'danger' : 'caution', title: 'Transfer fee',
      line: `The coin takes ${pct(chain.transferFeeBps / 100)} every time it moves, including buys and sells.`,
    });
  }
  if (t.top10Pct !== null && t.top10Pct >= T.top10Caution) {
    out.push({
      code: 'TOP10', severity: t.top10Pct >= T.top10Danger ? power : 'caution', title: 'Few big holders',
      line: `Top 10 wallets hold ${pct(t.top10Pct)}. Some may be exchanges or pools, but a big seller can crash the price.`,
    });
  }
  return out.sort(bySeverity);
}
