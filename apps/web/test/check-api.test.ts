import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CoinGecko, UserLimiter, type Deps } from '@poolwise/core';
import { replay } from '../../../packages/core/test/helpers.ts';
import { parseRich } from '../src/lib/rich.ts';
import { clientKey, createCheckApi, lazyDeps, type ApiBody } from '../src/server/check-api.ts';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const FAKE = 'BonkUg9t46HnxF4erZzmnB4Ae6oEcDS4V66zqUoUhwWY';
const PUMP = 'E8CUZq93Newgzk76WNmjmdjpmpmhNbrLM812y5Tmpump';

type Api = ReturnType<typeof createCheckApi>;
const call = async (api: Api, query: string, headers: Record<string, string> = {}) => {
  const res = await api(new Request(`http://localhost/api/check${query}`, { headers }));
  return { res, body: await res.json() as ApiBody };
};
const q = (s: string) => `?q=${encodeURIComponent(s)}`;
const text = (b: ApiBody) => b.lines.map((l) => l.map((s) => s.s).join('')).join('\n');
const answering = (respond: () => Response): Deps =>
  ({ cg: new CoinGecko({ apiKey: 'secret-key', retryDelayMs: 1, fetch: (async () => respond()) as never }), chain: null });
const untouched = answering(() => assert.fail('no request expected'));

test('a ticker returns the bot reply, attribution and non-custodial swap links', async () => {
  const { res, body } = await call(createCheckApi({ deps: () => replay('bonk').deps }), q('$BONK'));
  assert.equal(res.status, 200);
  assert.equal(body.kind, 'check');
  assert.match(text(body), /Best pool: /);
  assert.equal(text(body).split('\n').at(-1), 'Data by Coingecko API');
  const urls = body.buttons.flat().flatMap((b) => ('url' in b ? [b.url] : []));
  assert.equal(urls[0], `https://jup.ag/swap?sell=So11111111111111111111111111111111111111112&buy=${BONK}`);
  assert.match(urls[1]!, /^https:\/\/phantom\.com\/ul\/v1\/swap\//);
  assert.match(urls[2]!, /^https:\/\/www\.geckoterminal\.com\/solana\/pools\//);
});

test('the copycat is flagged, and its buttons lead to the listed coin', async () => {
  const { body } = await call(createCheckApi({ deps: () => replay('fake-bonk').deps }), q(FAKE));
  assert.match(text(body), /Hollow pool\./);
  assert.ok(body.buttons.flat().some((b) => 'q' in b && b.q === BONK && b.view === 'check'));
});

test('several matches come back as a pick list of addresses', async () => {
  const { body } = await call(createCheckApi({ deps: () => replay('pepe').deps }), q('PEPE'));
  assert.equal(body.kind, 'pick');
  const picks = body.buttons.flat();
  assert.ok(picks.length > 1);
  for (const b of picks) assert.ok('q' in b && b.q.length >= 32 && b.view === 'check');
});

test('flagged pools view', async () => {
  const api = createCheckApi({ deps: () => replay('jup').deps });
  const { body } = await call(api, '?view=traps&q=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN');
  assert.equal(body.kind, 'traps');
  assert.match(text(body), /^Flagged pools for JUP/);
  assert.equal((await call(api, '?view=traps&q=JUP')).res.status, 400);
});

test('the new-coin shortcut checks the newest pump.fun coin from new_pools', async () => {
  const { deps } = replay('pump');
  const at = (id: string, dex: string, created: string) => ({
    id, type: 'pool', attributes: { pool_created_at: created },
    relationships: { dex: { data: { id: dex } }, base_token: { data: { id: `solana_${id}` } } },
  });
  deps.cg.newPools = async () => ({ data: [at(BONK, 'raydium', '2026-12-15T12:00:00Z'), at(FAKE, 'pump-fun', '2026-12-15T10:00:00Z'), at(PUMP, 'pump-fun', '2026-12-15T11:00:00Z')] });
  const { res, body } = await call(createCheckApi({ deps: () => deps }), '?new=1');
  assert.equal(res.status, 200);
  assert.ok(text(body).includes(PUMP));

  deps.cg.newPools = async () => ({ data: [] });
  const none = await call(createCheckApi({ deps: () => deps }), '?new=1');
  assert.equal(none.body.kind, 'none');
});

test('empty and oversized input is refused before any request', async () => {
  const api = createCheckApi({ deps: () => untouched });
  for (const query of ['', '?q=', '?q=%20%20', q('a'.repeat(201))]) {
    const { res, body } = await call(api, query);
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(text(body), /didn't get that/);
  }
});

test('junk, Ethereum addresses and SOL get a plain answer without a request', async () => {
  const api = createCheckApi({ deps: () => untouched });
  assert.equal((await call(api, q('!!! ???'))).body.kind, 'unknown');
  assert.equal((await call(api, q('<img src=x onerror=alert(1)>'))).body.kind, 'unknown');
  assert.equal((await call(api, q('0x6982508145454ce325ddbe47a25d4ec3d2311933'))).body.kind, 'evm');
  assert.equal((await call(api, q('SOL'))).body.kind, 'sol');
});

test('an unknown coin says so', async () => {
  const api = createCheckApi({ deps: () => answering(() => Response.json({ data: [], coins: [] })) });
  const { res, body } = await call(api, q('zzqqxx'));
  assert.equal(res.status, 200);
  assert.equal(body.kind, 'none');
});

test('rate limit is per address and tells the caller when to retry', async () => {
  let t = 0;
  const now = () => t;
  const api = createCheckApi({ deps: () => untouched, now, limiter: new UserLimiter<string>(2, 60_000, now) });
  const from = (ip: string) => call(api, q('SOL'), { 'x-forwarded-for': ip });
  assert.equal((await from('1.1.1.1')).res.status, 200);
  assert.equal((await from('1.1.1.1')).res.status, 200);
  const { res, body } = await from('1.1.1.1');
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '60');
  assert.equal(body.kind, 'limited');
  assert.match(text(body), /Try again in 60 seconds/);
  assert.equal((await from('2.2.2.2')).res.status, 200);
  t = 60_001;
  assert.equal((await from('1.1.1.1')).res.status, 200);
});

test('limit key: last hop wins, IPv6 users share their /64', () => {
  const key = (ip: string) => clientKey(new Headers({ 'x-forwarded-for': ip }));
  assert.equal(key('9.9.9.9, 1.2.3.4'), '1.2.3.4');
  assert.equal(key('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(key('2001:db8:1:2:aaaa::1'), key('2001:0db8:0001:0002:bbbb:0:0:9'));
  assert.notEqual(key('2001:db8:1:2::1'), key('2001:db8:1:3::1'));
  assert.equal(clientKey(new Headers()), 'unknown');
});

test('repeat checks are served from a short cache, by address', async () => {
  let t = 0;
  const { deps, calls } = replay('fake-bonk');
  const api = createCheckApi({ deps: () => deps, now: () => t });
  const first = await call(api, q(FAKE));
  assert.equal(first.res.headers.get('x-poolwise-cache'), 'miss');
  assert.match(first.res.headers.get('cache-control')!, /s-maxage=30/);
  const sent = calls.length;
  const second = await call(api, q(`https://example.com/coin/${FAKE}`));
  assert.equal(second.res.headers.get('x-poolwise-cache'), 'hit');
  assert.equal(calls.length, sent);
  assert.deepEqual(second.body, first.body);
  t = 45_001;
  assert.equal((await call(api, q(FAKE))).res.headers.get('x-poolwise-cache'), 'miss');
});

test('provider trouble maps to friendly errors, is not cached and never leaks the key', async () => {
  for (const [status, code, kind] of [[429, 503, 'busy'], [500, 503, 'busy'], [503, 503, 'busy'], [401, 503, 'off']] as const) {
    let sent = 0;
    const logged: string[] = [];
    const d = answering(() => { sent++; return new Response('upstream detail', { status }); });
    const api = createCheckApi({ deps: () => d, log: (l) => logged.push(l) });
    const { res, body } = await call(api, q('BONK'));
    assert.equal(res.status, code);
    assert.equal(body.kind, kind);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const before = sent;
    await call(api, q('BONK'));
    assert.ok(sent > before, 'the failure was not cached');
    assert.ok(logged.length > 0);
    assert.ok(!/secret-key|upstream detail/.test(JSON.stringify(body) + logged.join()));
  }
  const broken = createCheckApi({ deps: () => ({ cg: { searchCoins: () => { throw new TypeError('boom secret'); } } as never, chain: null }), log: (l) => assert.ok(!l.includes('secret')) });
  const { res, body } = await call(broken, q('BONK'));
  assert.equal(res.status, 500);
  assert.equal(body.kind, 'error');
});

test('a missing CoinGecko key is reported as switched off', async () => {
  const { res, body } = await call(createCheckApi({ deps: lazyDeps({}) }), q('BONK'));
  assert.equal(res.status, 503);
  assert.equal(body.kind, 'off');
});

test('pages on other sites cannot use the API', async () => {
  const { res } = await call(createCheckApi({ deps: () => untouched }), q('BONK'), { 'sec-fetch-site': 'cross-site' });
  assert.equal(res.status, 403);
});

test('a hostile coin name stays inert text and cannot forge a button', async () => {
  const { deps, fx } = replay('fake-bonk');
  const evil = '<script>alert(1)</script>';
  for (const body of Object.values(fx.http)) {
    for (const o of [body.data, ...(body.included ?? [])].flat()) if (o?.attributes?.name === 'Bonk') o.attributes.name = evil;
  }
  const { body } = await call(createCheckApi({ deps: () => deps }), q(FAKE));
  const name = body.lines[0]![0]!;
  assert.equal(name.as, 'b');
  assert.ok(name.s.startsWith('<script>'), 'shown literally, as a string');
  for (const s of body.lines.flat()) assert.ok(s.as === undefined || s.as === 'b' || s.as === 'code');
  for (const b of body.buttons.flat()) assert.ok('url' in b ? b.url.startsWith('https://') : b.q.length >= 32);
});

test('reply markup: only <b> and <code> have meaning, entities are decoded once', () => {
  assert.deepEqual(parseRich('<b>A &amp;lt; B</b> x\n<i>&lt;b&gt;no&lt;/b&gt;</i>\n\n<code>z</code>'), [
    [{ s: 'A &lt; B', as: 'b' }, { s: ' x' }],
    [{ s: '<i><b>no</b></i>' }],
    [],
    [{ s: 'z', as: 'code' }],
  ]);
});
