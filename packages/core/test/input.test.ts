import assert from 'node:assert/strict';
import { test } from 'node:test';
import { age, isSolanaAddress, parseInput, parseMint, pct, price, safe, TtlCache, usd } from '../src/index.ts';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

test('addresses: bare, in links, invalid', () => {
  assert.ok(isSolanaAddress(BONK));
  assert.ok(isSolanaAddress('11111111111111111111111111111111'));
  assert.ok(!isSolanaAddress(BONK.slice(0, 40)));
  assert.ok(!isSolanaAddress(`0${BONK.slice(1)}`));
  assert.deepEqual(parseInput(` ${BONK} `), { kind: 'address', address: BONK });
  assert.deepEqual(parseInput(`look https://pump.fun/coin/${BONK}?x=1`), { kind: 'address', address: BONK });
});

test('tickers, names and junk', () => {
  assert.deepEqual(parseInput('$BONK'), { kind: 'query', query: 'BONK' });
  assert.deepEqual(parseInput('should I buy $WIF now or later my friend?'), { kind: 'query', query: 'WIF' });
  assert.deepEqual(parseInput('official  trump'), { kind: 'query', query: 'official trump' });
  assert.deepEqual(parseInput('0x6982508145454Ce325dDbE47a25d4ec3d2311933'), { kind: 'evm' });
  for (const bad of ['', '   ', '???', '/foo', 'https://example.com/x', 'this is a very long sentence about nothing at all', '<b>x</b>']) assert.equal(parseInput(bad).kind, 'unknown', bad);
});

test('number formatting', () => {
  assert.deepEqual([1_272_439, 173_394, 10_000, 4_747, 828, 0.4, 0, 5_950_000_000, 999_700].map(usd), ['$1.27M', '$173K', '$10K', '$4.7K', '$828', 'under $1', '$0', '$5.95B', '$1M']);
  assert.deepEqual([0.000001791, 0.18229, 55.539, 1234.5, 1e-12].map(price), ['$0.00000179', '$0.182', '$55.54', '$1,234.50', '$0.000000000001']);
  assert.deepEqual([40.33, 4.04, 0.8, 99.99, 100].map(pct), ['40%', '4%', '0.8%', 'over 99%', '100%']);
  assert.deepEqual([0.01, 1, 30, 72, 24 * 70, 24 * 800].map(age), ['1 minute', '1 hour', '30 hours', '3 days', '2 months', '2 years']);
});

test('coin names cannot inject HTML, links, mentions or reversed text', () => {
  assert.equal(safe('<a href="x">hi</a>'), '&lt;a href="x"&gt;hi&lt;/a&gt;');
  assert.equal(safe('‮OENET‏'), 'OENET');
  assert.ok(!safe('free-airdrop.com').includes('p.c'));
  assert.ok(!safe('@scammer').startsWith('@s'));
  assert.equal(safe('​'), '?');
  assert.equal([...safe('x'.repeat(99))].length, 24);
});

test('mint account parsing, including Token-2022 extensions', () => {
  const wrap = (info: object, type = 'mint') => ({ value: { data: { parsed: { type, info } } } });
  assert.deepEqual(parseMint(wrap({ mintAuthority: null, freezeAuthority: 'abc' })), { mintAuthorityOn: false, freezeAuthorityOn: true, transferFeeBps: 0, permanentDelegate: false });
  const t22 = parseMint(wrap({ mintAuthority: null, freezeAuthority: null, extensions: [
    { extension: 'permanentDelegate', state: { delegate: 'abc' } },
    { extension: 'transferFeeConfig', state: { newerTransferFee: { transferFeeBasisPoints: 500 } } },
  ] }));
  assert.deepEqual(t22, { mintAuthorityOn: false, freezeAuthorityOn: false, transferFeeBps: 500, permanentDelegate: true });
  assert.equal(parseMint(wrap({}, 'account')), null);
  assert.equal(parseMint({ value: null }), null);
});

test('cache: shares in-flight requests, expires, and forgets failures', async () => {
  let t = 0;
  let loads = 0;
  const c = new TtlCache(2, () => t);
  const load = async () => ++loads;
  assert.deepEqual(await Promise.all([c.get('a', 10, load), c.get('a', 10, load)]), [1, 1]);
  t = 11;
  assert.equal(await c.get('a', 10, load), 2);
  await assert.rejects(c.get('x', 10, async () => { throw new Error('no'); }));
  assert.equal(await c.get('x', 10, load), 3);
});
