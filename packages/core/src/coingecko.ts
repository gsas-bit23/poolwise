import { TtlCache } from './cache.ts';

const BASE = 'https://pro-api.coingecko.com/api/v3';
const NET = '/onchain/networks/solana';

/** `busy`: quota or provider trouble, try later. `notfound`: provider has no such thing. */
export class CoinGeckoError extends Error {
  readonly kind: 'busy' | 'notfound' | 'config';
  readonly status: number;
  constructor(kind: 'busy' | 'notfound' | 'config', status: number) {
    super(`CoinGecko ${kind} (${status})`);
    this.kind = kind;
    this.status = status;
  }
}

export interface ApiObject { id: string; type: string; attributes: Record<string, any>; relationships?: Record<string, any> }
export interface ApiList { data: ApiObject[]; included?: ApiObject[] }

export interface CoinGeckoOptions {
  apiKey: string;
  fetch?: typeof fetch;
  /** Requests allowed per minute across all users. */
  perMinute?: number;
  retryDelayMs?: number;
  now?: () => number;
}

const TTL = { pools: 45_000, info: 300_000, search: 60_000, coin: 3_600_000 };

export class CoinGecko {
  readonly #key: string;
  readonly #fetch: typeof fetch;
  readonly #perMinute: number;
  readonly #retryDelay: number;
  readonly #now: () => number;
  readonly #cache: TtlCache;
  #sent: number[] = [];

  constructor(o: CoinGeckoOptions) {
    this.#key = o.apiKey;
    this.#fetch = o.fetch ?? fetch;
    this.#perMinute = o.perMinute ?? 200;
    this.#retryDelay = o.retryDelayMs ?? 700;
    this.#now = o.now ?? Date.now;
    this.#cache = new TtlCache(2_000, this.#now);
  }

  async #request(path: string): Promise<any> {
    if (!this.#key) throw new CoinGeckoError('config', 0);
    for (let attempt = 0; ; attempt++) {
      const now = this.#now();
      this.#sent = this.#sent.filter((t) => t > now - 60_000);
      if (this.#sent.length >= this.#perMinute) throw new CoinGeckoError('busy', 429);
      this.#sent.push(now);
      let status = 0;
      let retryAfter = 0;
      try {
        const r = await this.#fetch(BASE + path, {
          headers: { 'x-cg-pro-api-key': this.#key, accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        });
        if (r.ok) return await r.json();
        status = r.status;
        retryAfter = Number(r.headers.get('retry-after')) * 1000 || 0;
        await r.body?.cancel();
      } catch { status = 0; }
      if (status === 404 || status === 400 || status === 422) throw new CoinGeckoError('notfound', status);
      if (status === 401 || status === 403) throw new CoinGeckoError('config', status);
      if (attempt >= 1) throw new CoinGeckoError('busy', status);
      await new Promise((res) => setTimeout(res, Math.min(retryAfter || this.#retryDelay, 3_000)));
    }
  }

  #get(path: string, ttl: number): Promise<any> {
    return this.#cache.get(path, ttl, () => this.#request(path));
  }

  tokenPools(mint: string, page = 1): Promise<ApiList> {
    return this.#get(`${NET}/tokens/${mint}/pools?include=base_token,quote_token,dex&page=${page}`, TTL.pools);
  }
  tokenInfo(mint: string): Promise<{ data: ApiObject }> { return this.#get(`${NET}/tokens/${mint}/info`, TTL.info); }
  token(mint: string): Promise<{ data: ApiObject }> { return this.#get(`${NET}/tokens/${mint}`, TTL.pools); }
  tokens(mints: string[]): Promise<ApiList> { return this.#get(`${NET}/tokens/multi/${mints.join(',')}`, TTL.search); }
  pool(address: string): Promise<{ data: ApiObject }> { return this.#get(`${NET}/pools/${address}`, TTL.info); }
  /** Per-side USD value of up to 50 pools in one call. */
  composition(addresses: string[]): Promise<ApiList> {
    return this.#get(`${NET}/pools/multi/${addresses.slice(0, 50).join(',')}?include_composition=true`, TTL.pools);
  }
  searchPools(query: string): Promise<ApiList> {
    return this.#get(`/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token,quote_token,dex`, TTL.search);
  }
  newPools(page = 1): Promise<ApiList> { return this.#get(`${NET}/new_pools?include=base_token,quote_token,dex&page=${page}`, TTL.pools); }
  searchCoins(query: string): Promise<{ coins: { id: string; name: string; symbol: string; market_cap_rank: number | null }[] }> {
    return this.#get(`/search?query=${encodeURIComponent(query)}`, TTL.search);
  }
  coin(id: string): Promise<{ id: string; name: string; symbol: string; platforms: Record<string, string> }> {
    return this.#get(`/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`, TTL.coin);
  }
}
