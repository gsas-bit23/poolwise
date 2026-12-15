import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATTRIBUTION, CoinGecko, CoinGeckoError, formatOutcome, formatTraps, lookup, type CheckResult, type Outcome, type Reply } from '../src/index.ts';
import { replay } from './helpers.ts';

const result = (o: Outcome): CheckResult => { assert.equal(o.kind, 'check'); return (o as { result: CheckResult }).result; };

/** Rules every data reply must follow to be accepted by Telegram. */
function assertSendable(r: Reply): void {
  assert.ok(r.html.endsWith(ATTRIBUTION));
  assert.ok(r.html.length < 4_096, `${r.html.length} chars`);
  assert.deepEqual(r.html.match(/<\/?[^>]+>/g)?.filter((t) => !/^<\/?(b|code)>$/.test(t)) ?? [], []);
  assert.ok(!/undefined|null|NaN|Infinity/.test(r.html), r.html);
  for (const b of r.buttons.flat()) {
    if ('data' in b) assert.ok(Buffer.byteLength(b.data) <= 64);
    else assert.doesNotThrow(() => new URL(b.url));
  }
}

test('BONK ticker: picks the listed coin and its deepest real pool', async () => {
  const { deps, calls } = replay('bonk');
  const o = await lookup(deps, '$BONK');
  const r = result(o);
  assert.equal(r.token.coingeckoId, 'bonk');
  assert.equal(r.best.pair, 'Bonk/SOL');
  assert.equal(r.level, 'ok');
  assert.equal(r.hiddenTwins, 1);
  assert.ok(r.best.liquidityUsd! > 100_000);
  const reply = formatOutcome(o);
  assertSendable(reply);
  assertSendable(formatTraps(r));
  assert.match(reply.html, /Deepest pool with \$\d+K liquidity/);
  assert.equal((reply.buttons[0]![0] as { url: string }).url, `https://jup.ag/swap?sell=So11111111111111111111111111111111111111112&buy=${r.token.address}`);
  const before = calls.length;
  await lookup(deps, '$BONK');
  assert.equal(calls.length, before, 'second check is served from cache');
});

test('JUP: healthy pick, holder note, four API calls', async () => {
  const { deps, fx, calls } = replay('jup');
  const o = await lookup(deps, fx.input);
  const r = result(o);
  assert.equal(r.best.dexId, 'meteora');
  assert.deepEqual(r.tokenWarnings.map((w) => w.code), ['TOP10']);
  assert.equal(calls.length, 4);
  assertSendable(formatOutcome(o));
});

test('fake Bonk: $1.7M pool is exposed as hollow and the listed coin is offered', async () => {
  const { deps, fx } = replay('fake-bonk');
  const o = await lookup(deps, fx.input);
  const r = result(o);
  assert.equal(r.level, 'danger');
  assert.ok(r.best.liquidityUsd! > 1_700_000 && r.best.counterSideUsd! < 10);
  assert.ok(r.best.warnings.some((w) => w.code === 'ONE_SIDED' && w.severity === 'danger'));
  assert.ok(r.token.freezeAuthorityOn === null && r.chain!.freezeAuthorityOn, 'freeze status comes from the chain');
  assert.match(r.listedTwin!.address, /^DezX/);
  const reply = formatOutcome(o);
  assertSendable(reply);
  assert.match(reply.html, /🔴 <b>Risky/);
  assert.ok(reply.buttons[0]![0]!.text.startsWith('Check the listed'));
});

test('fresh pump.fun coin: called new, and missing holder data is stated', async () => {
  const { deps, fx } = replay('pump');
  const o = await lookup(deps, fx.input);
  const r = result(o);
  assert.equal(r.best.dexId, 'pump-fun');
  assert.ok(r.best.warnings.some((w) => w.code === 'NEW_POOL'));
  assert.notEqual(r.level, 'ok');
  const reply = formatOutcome(o);
  assertSendable(reply);
  assert.match(reply.html, /launch curve/);
  if (r.token.top10Pct === null) assert.match(reply.html, /No data yet:.*top holders/);
});

test('PEPE: says the famous coin is elsewhere and lists look-alikes', async () => {
  const { deps } = replay('pepe');
  const o = await lookup(deps, 'PEPE');
  assert.equal(o.kind, 'pick');
  const reply = formatOutcome(o);
  assertSendable(reply);
  assert.match(reply.html, /is not a Solana coin/);
  assert.ok(reply.buttons.length >= 2 && reply.buttons.length <= 5);
});

test('if the chain and composition reads fail, the check still works and never claims "off"', async () => {
  const { deps, fx } = replay('fake-bonk');
  for (const k of Object.keys(fx.http)) if (k.includes('include_composition')) fx.http[k] = { __status: 500 };
  const o = await lookup({ ...deps, chain: null }, fx.input);
  const reply = formatOutcome(o);
  assertSendable(reply);
  assert.match(reply.html, /No data yet: minting, freeze/);
  assert.ok(!reply.html.includes('freeze off'));
});

test('inputs that need no data', async () => {
  const deps = { cg: new CoinGecko({ apiKey: 'x', fetch: (() => assert.fail('no request expected')) as never }), chain: null };
  for (const [text, kind] of [['SOL', 'sol'], ['So11111111111111111111111111111111111111112', 'sol'], ['0x6982508145454Ce325dDbE47a25d4ec3d2311933', 'evm'], ['???', 'unknown']] as const) {
    const o = await lookup(deps, text);
    assert.equal(o.kind, kind);
    assert.ok(formatOutcome(o).html.length > 10);
  }
});

const client = (statuses: number[], perMinute?: number) => {
  let i = 0;
  const cg = new CoinGecko({ apiKey: 'secret-key', perMinute, retryDelayMs: 1, fetch: (async () => new Response('{"data":[]}', { status: statuses[Math.min(i++, statuses.length - 1)] })) as never });
  return { cg, sent: () => i };
};
const failure = async (p: Promise<unknown>): Promise<CoinGeckoError> => p.then(() => assert.fail('should reject'), (e) => e);

test('CoinGecko errors: one retry on 429/5xx, none on 404, key never in the message', async () => {
  const recovers = client([429, 200]);
  await recovers.cg.newPools();
  assert.equal(recovers.sent(), 2);
  const down = client([503]);
  const e = await failure(down.cg.newPools());
  assert.deepEqual([e.kind, down.sent(), e.message.includes('secret')], ['busy', 2, false]);
  const missing = client([404]);
  assert.deepEqual([(await failure(missing.cg.newPools())).kind, missing.sent()], ['notfound', 1]);
  assert.equal((await failure(client([401]).cg.newPools())).kind, 'config');
});

test('global request cap protects the quota', async () => {
  const { cg, sent } = client([200], 2);
  await cg.newPools(1);
  await cg.newPools(2);
  assert.equal((await failure(cg.newPools(3))).kind, 'busy');
  assert.equal(sent(), 2);
});


test('junk text with no exact symbol or name match says nothing was found', async () => {
  const calls: string[] = [];
  const fetch = (async (url: string | URL | Request) => {
    const path = String(url);
    calls.push(path);
    if (path.includes('/search?')) return Response.json({ coins: [] });
    if (path.includes('/onchain/search/pools')) {
      return Response.json({
        data: [{ id: 'solana_p1', type: 'pool', attributes: { address: 'p1', name: 'ASDF / SOL', reserve_in_usd: '2700' },
          relationships: { base_token: { data: { id: 'solana_Asdf111', type: 'token' } }, quote_token: { data: { id: 'solana_So11111111111111111111111111111111111111112', type: 'token' } }, dex: { data: { id: 'pump-fun', type: 'dex' } } } }],
        included: [{ id: 'solana_Asdf111', type: 'token', attributes: { address: 'Asdf111', symbol: 'ASDF', name: 'asdf' } }],
      });
    }
    return Response.json({ data: [] });
  }) as typeof globalThis.fetch;
  const o = await lookup({ cg: new CoinGecko({ apiKey: 'test', fetch, retryDelayMs: 1 }), chain: null }, 'asdf qwer!!');
  assert.equal(o.kind, 'none');
  assert.match(formatOutcome(o).html, /No Solana coin found/);
});
