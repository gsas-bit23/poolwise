// Live test: needs COINGECKO_API_KEY (and optionally HELIUS_API_KEY). Run with `npm run test:live`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATTRIBUTION, CoinGecko, formatOutcome, heliusReader, lookup, type CheckResult } from '../../src/index.ts';

const cg = new CoinGecko({ apiKey: process.env.COINGECKO_API_KEY ?? '' });
const deps = { cg, chain: heliusReader(process.env.HELIUS_API_KEY) };
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

async function check(input: string): Promise<CheckResult> {
  const o = await lookup(deps, input);
  assert.equal(o.kind, 'check', `${input} -> ${o.kind}`);
  const { html, buttons } = formatOutcome(o);
  console.log(`\n${html}\n`);
  assert.ok(html.endsWith(ATTRIBUTION) && html.length < 4_096);
  assert.ok(!/undefined|NaN|Infinity/.test(html));
  assert.ok(buttons.length > 0);
  return (o as { result: CheckResult }).result;
}

for (const [name, mint] of [['BONK', BONK], ['JUP', JUP]] as const) {
  test(`${name}: a deep SOL/USDC pool wins and the switches are off`, async () => {
    const r = await check(mint);
    assert.equal(r.token.address, mint);
    assert.ok(r.pools.length > 20);
    assert.ok(r.best.liquidityUsd! > 50_000);
    assert.ok(['SOL', 'USDC', 'USDT'].includes(r.best.counter.symbol));
    assert.ok(r.best.ownSideUsd !== null && r.best.counterSideUsd !== null, 'composition is available');
    assert.equal(r.token.mintAuthorityOn, false);
    assert.equal(r.token.freezeAuthorityOn, false);
    assert.notEqual(r.level, 'danger');
  });
}

test('fresh pump.fun coin: found through new_pools, flagged as new', async () => {
  let mint = '';
  for (let page = 1; page <= 3 && !mint; page++) {
    const list = await cg.newPools(page);
    const p = list.data.find((x) => x.relationships?.dex.data.id === 'pump-fun');
    mint = p?.relationships?.base_token.data.id.replace('solana_', '') ?? '';
  }
  assert.ok(mint, 'new_pools returned a pump.fun pool');
  const r = await check(mint);
  assert.ok(r.pools.some((p) => p.warnings.some((w) => w.code === 'NEW_POOL')));
  assert.notEqual(r.level, 'ok');
});

test('BONK ticker resolves to the CoinGecko-listed coin first', async () => {
  const o = await lookup(deps, '$BONK');
  const first = o.kind === 'pick' ? o.resolution.candidates[0]!.address : o.kind === 'check' ? o.result.token.address : '';
  assert.equal(first, BONK);
});
