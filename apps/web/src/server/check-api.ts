import {
  BUSY, CoinGecko, CoinGeckoError, FAILED, TtlCache, UserLimiter, checkMint, formatOutcome, formatTraps, heliusReader,
  isSolanaAddress, lookup, parseInput, slowDown, type Button, type Deps, type Outcome, type Reply,
} from '@poolwise/core';
import { parseRich, type View, type WebButton, type WebReply } from '../lib/rich.ts';

export const MAX_INPUT = 200;
const RESULT_TTL = 45_000;
/** Lets Vercel's edge answer repeats. Errors are never stored. */
const SHARED = 'public, max-age=0, s-maxage=30';
const NEW_COIN_TRIES = 3;

export interface ApiBody extends WebReply { kind: Outcome['kind'] | 'traps' | 'invalid' | 'limited' | 'busy' | 'off' | 'error' }
export interface ApiOptions { deps: () => Deps | null; limiter?: UserLimiter<string>; now?: () => number; log?: (line: string) => void }

const OFF: Reply = { html: 'Live checks are switched off right now. Please try again later.', buttons: [] };
const NO_NEW_COIN: Reply = { html: 'No brand-new pump.fun coin to show right now. Please try again in a minute.', buttons: [] };

function webButton(b: Button): WebButton | null {
  if ('url' in b) return b.url.startsWith('https://') ? b : null;
  const [action, mint = ''] = b.data.split(':');
  if ((action !== 'c' && action !== 't') || !isSolanaAddress(mint)) return null;
  return { text: b.text, q: mint, view: action === 't' ? 'traps' : 'check' };
}

export const toWeb = (r: Reply): WebReply => ({
  lines: parseRich(r.html),
  buttons: r.buttons.map((row) => row.map(webButton).filter((b) => b !== null)).filter((row) => row.length),
});

/**
 * Who to count a request against. The last forwarded address is the one added by the closest proxy (Vercel, or Next itself),
 * so a made-up header in front of it does not help. One IPv6 user owns a whole /64, so those share a counter.
 */
export function clientKey(headers: Headers): string {
  const ip = (headers.get('x-forwarded-for')?.split(',').at(-1) ?? headers.get('x-real-ip') ?? '').trim().toLowerCase();
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1]!;
  if (!ip.includes(':')) return ip || 'unknown';
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const full = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${full.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** The newest pump.fun coin that already has a pool we can check. */
async function newestCoin(deps: Deps): Promise<Outcome | null> {
  for (let page = 1; page <= 2; page++) {
    const { data } = await deps.cg.newPools(page);
    const mints = data.filter((p) => p.relationships?.dex?.data?.id === 'pump-fun')
      .sort((a, b) => Date.parse(b.attributes.pool_created_at) - Date.parse(a.attributes.pool_created_at))
      .map((p) => String(p.relationships?.base_token?.data?.id ?? '').replace(/^solana_/, ''))
      .filter(isSolanaAddress);
    for (const mint of mints.slice(0, NEW_COIN_TRIES)) {
      const o = await checkMint(deps, mint);
      if (o.kind === 'check') return o;
    }
  }
  return null;
}

/** GET /api/check?q=<address, ticker or name>[&view=traps], or ?new=1 for the newest pump.fun coin. */
export function createCheckApi({ deps, limiter = new UserLimiter<string>(12), now = Date.now, log = console.error }: ApiOptions) {
  const results = new TtlCache(500, now);

  const respond = (status: number, kind: ApiBody['kind'], reply: Reply, headers: Record<string, string> = {}): Response =>
    Response.json({ kind, ...toWeb(reply) } satisfies ApiBody, {
      status, headers: { 'cache-control': status === 200 ? SHARED : 'no-store', 'x-content-type-options': 'nosniff', ...headers },
    });

  async function run(d: Deps, q: string, view: View, fresh: boolean): Promise<{ kind: ApiBody['kind']; reply: Reply }> {
    const o = fresh ? await newestCoin(d) : view === 'traps' ? await checkMint(d, q) : await lookup(d, q);
    if (!o) return { kind: 'none', reply: NO_NEW_COIN };
    if (view === 'traps' && o.kind === 'check') return { kind: 'traps', reply: formatTraps(o.result) };
    return { kind: o.kind, reply: formatOutcome(o) };
  }

  return async function GET(req: Request): Promise<Response> {
    // Pages on other sites may not spend our API quota.
    if (req.headers.get('sec-fetch-site') === 'cross-site') return respond(403, 'invalid', FAILED);
    const wait = limiter.take(clientKey(req.headers));
    if (wait) return respond(429, 'limited', slowDown(wait), { 'retry-after': String(wait) });

    const params = new URL(req.url).searchParams;
    const fresh = params.get('new') === '1';
    const q = (params.get('q') ?? '').trim();
    const view: View = params.get('view') === 'traps' ? 'traps' : 'check';
    const input = parseInput(q);
    if (!fresh && (!q || q.length > MAX_INPUT || (view === 'traps' && input.kind !== 'address'))) {
      return respond(400, 'invalid', formatOutcome({ kind: 'unknown' }));
    }
    const d = deps();
    if (!d) return respond(503, 'off', OFF);

    const subject = input.kind === 'address' ? input.address : q;
    const key = fresh ? 'new' : `${view}:${subject}`;
    let hit = true;
    try {
      const { kind, reply } = await results.get(key, RESULT_TTL, () => { hit = false; return run(d, subject, view, fresh); });
      return respond(200, kind, reply, { 'x-poolwise-cache': hit ? 'hit' : 'miss' });
    } catch (e) {
      const known = e instanceof CoinGeckoError ? e : null;
      log(`web check failed: ${known ? known.message : e instanceof Error ? e.name : 'unknown error'}`);
      if (known?.kind === 'busy') return respond(503, 'busy', BUSY, { 'retry-after': '60' });
      if (known?.kind === 'config') return respond(503, 'off', OFF);
      return respond(500, 'error', FAILED);
    }
  };
}

/** Reads the keys on the server at request time. Null when the CoinGecko key is missing. */
export function lazyDeps(env: Record<string, string | undefined> = process.env): () => Deps | null {
  let made: Deps | null = null;
  return () => {
    if (!made && env.COINGECKO_API_KEY) {
      made = { cg: new CoinGecko({ apiKey: env.COINGECKO_API_KEY, perMinute: 120 }), chain: heliusReader(env.HELIUS_API_KEY) };
    }
    return made;
  };
}
