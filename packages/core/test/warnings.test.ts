import assert from 'node:assert/strict';
import { test } from 'node:test';
import { poolWarnings, tokenWarnings, type Pool, type WarningCode } from '../src/index.ts';
import { pool, token } from './helpers.ts';

const flags = (over: Partial<Pool>, anchorPrice: number | null = 1, bestLiquidity: number | null = null) =>
  Object.fromEntries(poolWarnings(pool(over), { anchorPrice, bestLiquidity }).map((w) => [w.code, w.severity])) as Partial<Record<WarningCode, string>>;

test('a healthy pool has no warnings', () => assert.deepEqual(flags({}), {}));

test('thin pool: below $5K, below $1K, and tiny next to the best pool', () => {
  assert.equal(flags({ liquidityUsd: 4_999 }).THIN, 'caution');
  assert.equal(flags({ liquidityUsd: 5_000 }).THIN, undefined);
  assert.equal(flags({ liquidityUsd: 999 }).THIN, 'danger');
  assert.equal(flags({ liquidityUsd: 9_000 }, 1, 1_000_000).THIN, 'caution');
  assert.equal(flags({ liquidityUsd: 11_000 }, 1, 1_000_000).THIN, undefined);
});

test('hollow pool: almost nothing on the cash side', () => {
  assert.equal(flags({ liquidityUsd: 1_700_000, ownSideUsd: 1_699_995, counterSideUsd: 5 }).ONE_SIDED, 'danger');
  assert.equal(flags({ liquidityUsd: 100_000, ownSideUsd: 97_000, counterSideUsd: 3_000 }).ONE_SIDED, 'caution');
  assert.equal(flags({ liquidityUsd: 100_000, ownSideUsd: 90_000, counterSideUsd: 10_000 }).ONE_SIDED, undefined);
  assert.equal(flags({ liquidityUsd: 100_000, ownSideUsd: null, counterSideUsd: null }).ONE_SIDED, undefined);
});

test('a launch curve starts with little cash, so it is a caution, not a danger', () => {
  assert.equal(flags({ dexId: 'pump-fun', liquidityUsd: 2_000, ownSideUsd: 1_998, counterSideUsd: 2 }).ONE_SIDED, 'caution');
});

test('odd volume: 20x, 100x, and a drained pool', () => {
  assert.equal(flags({ volume24hUsd: 3_990_000 }).ODD_VOLUME, undefined);
  assert.equal(flags({ volume24hUsd: 4_000_000 }).ODD_VOLUME, 'caution');
  assert.equal(flags({ volume24hUsd: 20_000_000 }).ODD_VOLUME, 'danger');
  const drained = poolWarnings(pool({ liquidityUsd: 1_400, volume24hUsd: 1_300_000 }), { anchorPrice: 1, bestLiquidity: null });
  assert.equal(drained[0]!.title, 'Liquidity almost gone');
  assert.match(drained[0]!.line, /\$1\.3M traded in 24h but only \$1\.4K is left/);
});

test('price off the main pool, both directions', () => {
  assert.equal(flags({ priceUsd: 1.049 }).PRICE_OFF, undefined);
  assert.equal(flags({ priceUsd: 1.06 }).PRICE_OFF, 'caution');
  assert.equal(flags({ priceUsd: 0.7 }).PRICE_OFF, 'danger');
  assert.equal(flags({ priceUsd: 3 }, null).PRICE_OFF, undefined);
  const high = poolWarnings(pool({ priceUsd: 3.6 }), { anchorPrice: 1, bestLiquidity: null });
  assert.match(high[0]!.line, /3\.6x the main pool/);
});

test('new pool, few wallets, ghost pool', () => {
  assert.equal(flags({ ageHours: 23.9 }).NEW_POOL, 'caution');
  assert.equal(flags({ ageHours: 24 }).NEW_POOL, undefined);
  assert.equal(flags({ trades24h: 2_000, wallets24h: 100 }).FEW_WALLETS, 'caution');
  assert.equal(flags({ trades24h: 6_000, wallets24h: 2 }).FEW_WALLETS, 'danger');
  assert.equal(flags({ trades24h: 99, wallets24h: 1 }).FEW_WALLETS, undefined);
  assert.equal(flags({ wallets24h: 1, trades24h: 2 }).GHOST, 'danger');
  assert.equal(flags({ wallets24h: 8, trades24h: 9 }).GHOST, 'caution');
  assert.equal(flags({ wallets24h: 8, trades24h: 9, ageHours: 2 }).GHOST, undefined);
});

test('pools for other coins and unusual pairs are labelled, not called traps', () => {
  const wif = { address: 'WIF', symbol: 'WIF', name: 'dogwifhat' };
  assert.equal(flags({ side: 'quote', counter: wif }).OTHER_COIN, 'info');
  assert.equal(flags({ side: 'base', counter: wif }).ODD_PAIR, 'info');
});

test('missing numbers never trigger a warning', () => {
  assert.deepEqual(flags({ priceUsd: null, liquidityUsd: null, volume24hUsd: null, trades24h: null, wallets24h: null, ageHours: null }), {});
});

test('every warning line carries a number or a named on/off switch', () => {
  const all = [
    ...poolWarnings(pool({ liquidityUsd: 900, priceUsd: 2, volume24hUsd: 500_000, trades24h: 900, wallets24h: 3, ageHours: 2 }), { anchorPrice: 1, bestLiquidity: null }),
    ...poolWarnings(pool({ wallets24h: 0, trades24h: 0 }), { anchorPrice: 1, bestLiquidity: null }),
    ...tokenWarnings(token({ top10Pct: 90, mintAuthorityOn: true, freezeAuthorityOn: true }), null, null),
  ];
  assert.ok(all.length >= 8);
  for (const w of all) assert.match(w.line, /\d|authority is still active/, w.code);
});

test('token switches: on-chain value wins over CoinGecko, CoinGecko fills gaps, unknown stays silent', () => {
  const codes = (t = token(), chain: Parameters<typeof tokenWarnings>[1] = null) => tokenWarnings(t, chain, null).map((w) => `${w.code}:${w.severity}`);
  const on = { mintAuthorityOn: true, freezeAuthorityOn: true, transferFeeBps: 0, permanentDelegate: false };
  assert.deepEqual(codes(token(), on), ['FREEZE_ON:danger', 'MINT_ON:danger']);
  assert.deepEqual(codes(token({ mintAuthorityOn: true })), ['MINT_ON:danger']);
  assert.deepEqual(codes(token({ mintAuthorityOn: null, freezeAuthorityOn: null })), []);
  assert.deepEqual(codes(token({ coingeckoId: 'usd-coin' }), on), ['FREEZE_ON:caution', 'MINT_ON:caution']);
  assert.deepEqual(codes(token(), { ...on, mintAuthorityOn: false, freezeAuthorityOn: false, transferFeeBps: 500, permanentDelegate: true }), ['DELEGATE:danger', 'TRANSFER_FEE:caution']);
});

test('holders and honeypot', () => {
  const sev = (o: Parameters<typeof token>[0]) => tokenWarnings(token(o), null, null)[0]?.severity;
  assert.equal(sev({ top10Pct: 49.9 }), undefined);
  assert.equal(sev({ top10Pct: 50 }), 'caution');
  assert.equal(sev({ top10Pct: 80 }), 'danger');
  assert.equal(sev({ top10Pct: 80, coingeckoId: 'x' }), 'caution');
  assert.equal(sev({ honeypot: true }), 'danger');
  assert.equal(sev({ honeypot: false }), undefined);
});
