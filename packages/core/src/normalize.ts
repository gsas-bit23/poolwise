import type { ApiList, ApiObject } from './coingecko.ts';
import type { Pool, TokenInfo, TokenRef } from './types.ts';

export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const stripNet = (id: string): string => id.replace(/^solana_/, '');

const isOn = (v: unknown): boolean | null => {
  if (v === 'no' || v === false) return false;
  if (v === 'yes' || v === true) return true;
  return null;
};

export function tokenRefs(list: ApiList): Map<string, TokenRef & { coingeckoId: string | null }> {
  const m = new Map<string, TokenRef & { coingeckoId: string | null }>();
  for (const o of list.included ?? []) {
    if (o.type !== 'token') continue;
    const a = o.attributes;
    m.set(a.address, { address: a.address, symbol: a.symbol ?? '?', name: a.name ?? a.symbol ?? '?', coingeckoId: a.coingecko_coin_id ?? null });
  }
  return m;
}

export function toPools(list: ApiList, mint: string, now: number): Pool[] {
  const tokens = tokenRefs(list);
  const dexNames = new Map((list.included ?? []).filter((o) => o.type === 'dex').map((o) => [o.id, String(o.attributes.name)]));
  const ref = (id: string): TokenRef => tokens.get(id) ?? { address: id, symbol: '?', name: '?' };
  return list.data.flatMap((p: ApiObject) => {
    const a = p.attributes;
    const base = stripNet(p.relationships?.base_token?.data?.id ?? '');
    const quote = stripNet(p.relationships?.quote_token?.data?.id ?? '');
    if (base !== mint && quote !== mint) return [];
    const side = base === mint ? 'base' as const : 'quote' as const;
    const dexId = p.relationships?.dex?.data?.id ?? 'unknown';
    const tx = a.transactions?.h24;
    const buys = num(tx?.buys);
    const sells = num(tx?.sells);
    const created = a.pool_created_at ? Date.parse(a.pool_created_at) : NaN;
    return [{
      address: a.address,
      dexId,
      dexName: dexNames.get(dexId) ?? dexId,
      pair: `${ref(base).symbol}/${ref(quote).symbol}`,
      side,
      counter: ref(side === 'base' ? quote : base),
      priceUsd: num(a.token_price_usd ?? (side === 'base' ? a.base_token_price_usd : a.quote_token_price_usd)),
      liquidityUsd: num(a.reserve_in_usd),
      ownSideUsd: null,
      counterSideUsd: null,
      volume24hUsd: num(a.volume_usd?.h24),
      trades24h: buys === null && sells === null ? null : (buys ?? 0) + (sells ?? 0),
      wallets24h: num(tx?.unique_traders),
      createdAt: a.pool_created_at ?? null,
      ageHours: Number.isFinite(created) ? Math.max(0, (now - created) / 3_600_000) : null,
    }];
  });
}

/** Adds the per-side values from a composition response. Pools it does not cover keep null sides. */
export function addComposition(pools: Pool[], list: ApiList | null): Pool[] {
  const sides = new Map((list?.data ?? []).map((o) => [o.attributes.address as string, o.attributes]));
  return pools.map((p) => {
    const a = sides.get(p.address);
    if (!a) return p;
    const base = num(a.base_token_liquidity_usd);
    const quote = num(a.quote_token_liquidity_usd);
    return { ...p, ownSideUsd: p.side === 'base' ? base : quote, counterSideUsd: p.side === 'base' ? quote : base };
  });
}

export function toTokenInfo(o: ApiObject): TokenInfo {
  const a = o.attributes;
  return {
    address: a.address,
    symbol: a.symbol ?? '?',
    name: a.name ?? a.symbol ?? '?',
    coingeckoId: a.coingecko_coin_id ?? null,
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    holders: num(a.holders?.count),
    mintAuthorityOn: isOn(a.mint_authority),
    freezeAuthorityOn: isOn(a.freeze_authority),
    honeypot: isOn(a.is_honeypot),
  };
}
