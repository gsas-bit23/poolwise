import { isSolanaAddress } from './base58.ts';
import { CoinGeckoError, type ApiList, type CoinGecko } from './coingecko.ts';
import { PAY_MINTS, T } from './constants.ts';
import { num, stripNet, tokenRefs } from './normalize.ts';
import type { Candidate } from './types.ts';

export type Input =
  | { kind: 'address'; address: string }
  | { kind: 'query'; query: string }
  | { kind: 'evm' }
  | { kind: 'unknown' };

/** Finds a mint (bare or inside a pasted link), else treats short text as a ticker or name. */
export function parseInput(raw: string): Input {
  const text = raw.trim();
  if (!text) return { kind: 'unknown' };
  if (/\b0x[0-9a-fA-F]{40}\b/.test(text)) return { kind: 'evm' };
  for (const m of text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g) ?? []) if (isSolanaAddress(m)) return { kind: 'address', address: m };
  const tagged = text.match(/\$([\p{L}\p{N}_.+-]{1,24})/u);
  if (tagged) return { kind: 'query', query: tagged[1]! };
  const query = text.replace(/^\$/, '').replace(/\s+/g, ' ');
  if (query.length > 32 || query.split(' ').length > 4 || query.startsWith('/') || /[<>{}\\]|:\/\//.test(query) || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(query)) {
    return { kind: 'unknown' };
  }
  return { kind: 'query', query };
}

export interface Resolution {
  query: string;
  candidates: Candidate[];
  /** Same-name coins left out because they have almost no liquidity. */
  hidden: number;
  /** A well-known coin with this ticker that does not live on Solana. */
  elsewhere: { name: string; symbol: string } | null;
}

const key = (s: string): string => s.trim().replace(/^\$/, '').toLowerCase();

async function optional<V>(p: Promise<V>): Promise<V | null> {
  try { return await p; } catch (e) {
    if (e instanceof CoinGeckoError && e.kind === 'notfound') return null;
    throw e;
  }
}

/** Ticker or name -> Solana coins that use it, listed coins first. */
export async function resolveQuery(cg: CoinGecko, query: string): Promise<Resolution> {
  const q = key(query);
  const [search, pools] = await Promise.all([optional(cg.searchCoins(query)), optional(cg.searchPools(query))]);

  const inPools = [...(pools ? tokenRefs(pools).values() : [])];
  const coins = search?.coins ?? [];
  const bySymbol = <X extends { symbol: string }>(x: X[]) => x.filter((t) => key(t.symbol) === q);
  const byName = <X extends { name: string }>(x: X[]) => x.filter((t) => key(t.name) === q);
  let found = [...new Map([...bySymbol(inPools), ...byName(inPools)].map((t) => [t.address, t])).values()];
  const exactCoins = [...new Map([...bySymbol(coins), ...byName(coins)].map((c) => [c.id, c])).values()]
    .sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9));

  // Listed coins that the pool search missed: ask CoinGecko for their Solana address.
  const top = exactCoins.slice(0, 2);
  const details = await Promise.all(top.map((c) => (found.some((t) => t.coingeckoId === c.id) ? null : optional(cg.coin(c.id)))));
  let elsewhere: Resolution['elsewhere'] = null;
  details.forEach((d, i) => {
    if (!d) return;
    const address = d.platforms?.solana;
    const coin = top[i]!;
    if (address && isSolanaAddress(address)) {
      if (!found.some((t) => t.address === address)) found.push({ address, symbol: coin.symbol, name: coin.name, coingeckoId: coin.id });
    } else if (i === 0 && (coin.market_cap_rank ?? Infinity) <= T.knownRank) elsewhere = { name: coin.name, symbol: coin.symbol };
  });

  // No listed coin has this exact name: add a well-known one that starts with it ("fart" -> Fartcoin).
  if (q.length >= 3 && !found.some((t) => t.coingeckoId)) {
    const near = coins.filter((c) => !exactCoins.includes(c) && (c.market_cap_rank ?? Infinity) <= T.knownRank
      && (key(c.symbol).startsWith(q) || key(c.name).startsWith(q))).slice(0, 2);
    for (const d of await Promise.all(near.map((c) => optional(cg.coin(c.id))))) {
      const address = d?.platforms?.solana;
      if (d && address && isSolanaAddress(address)) found.push({ address, symbol: d.symbol.toUpperCase(), name: d.name, coingeckoId: d.id });
    }
  }

  // Nothing matches: offer the closest coins instead of guessing one.
  if (!found.length) {
    const seen = new Set<string>();
    for (const p of pools?.data ?? []) {
      const address = stripNet(p.relationships?.base_token?.data?.id ?? '');
      const t = inPools.find((x) => x.address === address);
      if (t && !PAY_MINTS.has(address) && !seen.has(address)) { seen.add(address); found.push(t); }
    }
  }
  if (!found.length) return { query, candidates: [], hidden: 0, elsewhere };

  found = found.slice(0, 30);
  const stats = await optional(cg.tokens(found.map((t) => t.address)));
  const byAddress = new Map((stats?.data ?? []).map((o) => [o.attributes.address as string, o.attributes]));
  // The token endpoint has no totals for some coins, so fall back to the pools the search returned.
  const depth = pools ? depthByToken(pools) : new Map<string, number>();
  const rank = new Map(coins.map((c) => [c.id, c.market_cap_rank]));
  let candidates: Candidate[] = found.map((t) => {
    const a = byAddress.get(t.address);
    return {
      ...t,
      rank: t.coingeckoId ? rank.get(t.coingeckoId) ?? null : null,
      liquidityUsd: num(a?.total_reserve_in_usd) ?? depth.get(t.address) ?? null,
      volume24hUsd: num(a?.volume_usd?.h24),
    };
  });
  const real = candidates.filter((c) => c.coingeckoId || (c.liquidityUsd ?? 0) >= T.dustUsd);
  const hidden = real.length ? candidates.length - real.length : 0;
  if (real.length) candidates = real;
  candidates.sort((a, b) =>
    Number(!!b.coingeckoId) - Number(!!a.coingeckoId)
    || (a.rank ?? 1e9) - (b.rank ?? 1e9)
    || (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0)
    || (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0));
  return { query, candidates: candidates.slice(0, 5), hidden, elsewhere };
}

/** Liquidity per token, summed over the pools in one search response. */
function depthByToken(list: ApiList): Map<string, number> {
  const depth = new Map<string, number>();
  for (const p of list.data) {
    for (const side of ['base_token', 'quote_token']) {
      const id = stripNet(p.relationships?.[side]?.data?.id ?? '');
      depth.set(id, (depth.get(id) ?? 0) + (num(p.attributes.reserve_in_usd) ?? 0));
    }
  }
  return depth;
}

/** The CoinGecko-listed coin that shares `symbol`, if `mint` is not that coin. */
export async function findListedTwin(cg: CoinGecko, mint: string, symbol: string): Promise<Candidate | null> {
  if (!key(symbol) || symbol === '?') return null;
  const list = await cg.searchPools(symbol);
  const refs = tokenRefs(list);
  const depth = depthByToken(list);
  const twins = [...refs.values()]
    .filter((t) => t.coingeckoId && t.address !== mint && key(t.symbol) === key(symbol))
    .sort((a, b) => (depth.get(b.address) ?? 0) - (depth.get(a.address) ?? 0));
  const t = twins[0];
  return t ? { ...t, rank: null, liquidityUsd: null, volume24hUsd: null } : null;
}
