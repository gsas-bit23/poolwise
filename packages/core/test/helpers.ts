import { readFileSync } from 'node:fs';
import { CoinGecko, SOL_MINT, type ChainMint, type Deps, type Pool, type TokenInfo } from '../src/index.ts';

interface Fixture { input: string; now: number; chain: Record<string, ChainMint | null>; http: Record<string, any> }

/** Dependencies that replay recorded live answers; anything not recorded fails the test. */
export function replay(name: string): { fx: Fixture; deps: Deps; calls: string[] } {
  const fx: Fixture = JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
  const calls: string[] = [];
  const fetch = (async (url: string | URL | Request) => {
    const path = String(url).replace('https://pro-api.coingecko.com/api/v3', '');
    calls.push(path);
    const body = fx.http[path];
    if (!body) throw new Error(`not recorded: ${path}`);
    return body.__status ? new Response('{}', { status: body.__status }) : Response.json(body);
  }) as typeof globalThis.fetch;
  return {
    fx, calls,
    deps: { cg: new CoinGecko({ apiKey: 'test', fetch, retryDelayMs: 1 }), chain: { read: async (m) => fx.chain[m] ?? null }, now: () => fx.now },
  };
}

let n = 0;
/** A healthy two-sided SOL pool; override what a test cares about. */
export function pool(over: Partial<Pool> = {}): Pool {
  const liquidityUsd = over.liquidityUsd === undefined ? 200_000 : over.liquidityUsd;
  return {
    address: `pool${++n}`, dexId: 'raydium', dexName: 'Raydium', pair: 'CAT/SOL', side: 'base',
    counter: { address: SOL_MINT, symbol: 'SOL', name: 'Wrapped SOL' },
    priceUsd: 1, liquidityUsd, ownSideUsd: liquidityUsd === null ? null : liquidityUsd / 2, counterSideUsd: liquidityUsd === null ? null : liquidityUsd / 2,
    volume24hUsd: 100_000, trades24h: 900, wallets24h: 300, createdAt: '2025-01-01T00:00:00Z', ageHours: 5_000, ...over,
  };
}

export const token = (over: Partial<TokenInfo> = {}): TokenInfo => ({
  address: 'M', symbol: 'CAT', name: 'Cat', coingeckoId: null, top10Pct: 20, holders: 1_000,
  mintAuthorityOn: false, freezeAuthorityOn: false, honeypot: null, ...over,
});
