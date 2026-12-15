import { CoinGeckoError, type ApiList, type CoinGecko } from './coingecko.ts';
import { CURVE_DEXES, PAY_MINTS, SOL_MINT, T } from './constants.ts';
import { addComposition, num, stripNet, tokenRefs, toPools, toTokenInfo } from './normalize.ts';
import { findListedTwin, parseInput, resolveQuery, type Resolution } from './resolve.ts';
import { rankPools } from './score.ts';
import type { MintReader } from './solana.ts';
import type { CheckResult, TokenInfo } from './types.ts';
import { tokenWarnings } from './warnings.ts';

export interface Deps { cg: CoinGecko; chain: MintReader | null; now?: () => number }

export type Outcome =
  | { kind: 'check'; result: CheckResult }
  | { kind: 'pick'; resolution: Resolution }
  | { kind: 'none'; query: string; elsewhere: Resolution['elsewhere'] }
  | { kind: 'nopools'; address: string }
  | { kind: 'sol' }
  | { kind: 'evm' }
  | { kind: 'unknown' };

const PAGE = 20;
const MAX_PAGES = 2;

const soft = <V>(p: Promise<V>): Promise<V | null> => p.catch(() => null);

export async function checkMint(deps: Deps, address: string, followPool = true): Promise<Outcome> {
  if (address === SOL_MINT) return { kind: 'sol' };
  const { cg } = deps;
  const infoP = soft(cg.tokenInfo(address));
  const chainP = deps.chain ? deps.chain.read(address) : Promise.resolve(null);
  let first: ApiList;
  try {
    first = await cg.tokenPools(address);
  } catch (e) {
    if (!(e instanceof CoinGeckoError) || e.kind !== 'notfound') throw e;
    first = { data: [] };
  }
  if (!first.data.length) {
    // People often paste a pool address from a chart site. Look up which coin it trades.
    if (followPool) {
      const pool = await cg.pool(address).catch((e: unknown) => {
        if (e instanceof CoinGeckoError && e.kind === 'notfound') return null;
        throw e;
      });
      const base = stripNet(pool?.data.relationships?.base_token?.data?.id ?? '');
      const quote = stripNet(pool?.data.relationships?.quote_token?.data?.id ?? '');
      const mint = PAY_MINTS.has(base) && quote && !PAY_MINTS.has(quote) ? quote : base;
      if (mint) return checkMint(deps, mint, false);
    }
    return { kind: 'nopools', address };
  }

  const lists: ApiList[] = [first];
  let truncated = false;
  if (first.data.length >= PAGE) {
    const rest = await Promise.all(Array.from({ length: MAX_PAGES - 1 }, (_, i) => soft(cg.tokenPools(address, i + 2))));
    for (const r of rest) if (r) lists.push(r);
    truncated = rest.some((r) => !r) || rest.at(-1)!.data.length >= PAGE;
  }
  const now = (deps.now ?? Date.now)();
  const found = [...new Map(lists.flatMap((l) => toPools(l, address, now)).map((p) => [p.address, p])).values()];
  if (!found.length) return { kind: 'nopools', address };
  const pools = addComposition(found, await soft(cg.composition(found.map((p) => p.address))));

  const [infoRes, chain] = await Promise.all([infoP, chainP]);
  const ref = tokenRefs(first).get(address);
  const token: TokenInfo = infoRes
    ? toTokenInfo(infoRes.data)
    : {
        address, symbol: ref?.symbol ?? '?', name: ref?.name ?? '?', coingeckoId: ref?.coingeckoId ?? null,
        top10Pct: null, holders: null, mintAuthorityOn: null, freezeAuthorityOn: null, honeypot: null,
      };

  const { ranked, anchor } = rankPools(pools);
  const best = ranked[0]!;
  const [twin, meta] = await Promise.all([
    token.coingeckoId ? null : soft(findListedTwin(cg, address, token.symbol)),
    CURVE_DEXES.has(best.dexId) ? soft(cg.token(address)) : null,
  ]);
  const curve = num(meta?.data.attributes.launchpad_details?.graduation_percentage);
  const tw = tokenWarnings(token, chain, twin);
  const has = (s: string) => best.warnings.some((w) => w.severity === s);
  const level = tw.some((w) => w.severity === 'danger') || has('danger') || best.score.total < T.riskyScore ? 'danger'
    : has('caution') || tw.some((w) => w.code === 'COPYCAT') ? 'caution' : 'ok';
  return {
    kind: 'check',
    result: {
      token, chain, tokenWarnings: tw, listedTwin: twin, pools: ranked, best, anchor, truncated,
      curvePct: curve === null ? null : Math.min(100, Math.max(0, curve)), level, checkedAt: now,
    },
  };
}

/** Entry point shared by the bot and the command-line harness. */
export async function lookup(deps: Deps, text: string): Promise<Outcome> {
  const input = parseInput(text);
  if (input.kind === 'evm' || input.kind === 'unknown') return { kind: input.kind };
  if (input.kind === 'address') return checkMint(deps, input.address);
  if (/^(w?sol|solana)$/i.test(input.query)) return { kind: 'sol' };
  const resolution = await resolveQuery(deps.cg, input.query);
  const { candidates, elsewhere } = resolution;
  if (!candidates.length) return { kind: 'none', query: input.query, elsewhere };
  const exact = candidates.length === 1 && !elsewhere
    && [candidates[0]!.symbol, candidates[0]!.name].some((s) => s.replace(/^\$/, '').toLowerCase() === input.query.toLowerCase());
  if (!exact) return { kind: 'pick', resolution };
  const outcome = await checkMint(deps, candidates[0]!.address);
  if (outcome.kind === 'check') outcome.result.hiddenTwins = resolution.hidden;
  return outcome;
}
