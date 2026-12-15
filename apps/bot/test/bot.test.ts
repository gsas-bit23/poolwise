import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CoinGecko, type Deps } from '@poolwise/core';
import { replay } from '../../../packages/core/test/helpers.ts';
import { createBot } from '../src/bot.ts';
import { UserLimiter } from '../src/ratelimit.ts';

const FAKE = 'BonkUg9t46HnxF4erZzmnB4Ae6oEcDS4V66zqUoUhwWY';

/** Feeds updates to the real bot and captures what it would send to Telegram. */
function harness(deps: Deps, limiter?: UserLimiter) {
  const sent: { method: string; payload: any }[] = [];
  const bot = createBot({
    token: '1:test', deps, limiter, siteUrl: 'https://example.com',
    botInfo: { id: 1, is_bot: true, first_name: 'Poolwise', username: 'poolwise_test_bot' } as never,
  });
  bot.api.config.use(async (_prev, method, payload) => { sent.push({ method, payload }); return { ok: true, result: true } as never; });
  const from = { id: 7, is_bot: false, first_name: 'T' };
  let id = 0;
  const message = (text: string, type = 'private') => ({
    message_id: ++id, date: 0, from, chat: { id: 7, type, first_name: 'T' }, text,
    ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }] } : {}),
  });
  return {
    texts: () => sent.filter((s) => s.method === 'sendMessage').map((s) => s.payload),
    say: (text: string, type?: string) => bot.handleUpdate({ update_id: ++id, message: message(text, type) } as never),
    tap: (data: string) => bot.handleUpdate({ update_id: ++id, callback_query: { id: '1', from, chat_instance: '1', data, message: message('x') } } as never),
  };
}
const offline: Deps = { cg: new CoinGecko({ apiKey: 'x', fetch: (() => assert.fail('no request expected')) as never }), chain: null };

test('/start is three lines, /help links the guide, unknown commands get a hint', async () => {
  const h = harness(offline);
  await h.say('/start');
  await h.say('/help');
  await h.say('/wat');
  const [start, help, wat] = h.texts();
  assert.equal(start.text.split('\n').length, 3);
  assert.equal(help.reply_markup.inline_keyboard[0][0].url, 'https://example.com/docs');
  assert.match(wat.text, /didn't get that/);
});

test('a ticker gets an HTML reply with trade buttons and no link preview', async () => {
  const h = harness(replay('bonk').deps);
  await h.say('$BONK');
  const [m] = h.texts();
  assert.equal(m.parse_mode, 'HTML');
  assert.equal(m.link_preview_options.is_disabled, true);
  assert.match(m.text, /Best pool/);
  assert.match(m.reply_markup.inline_keyboard[0][0].url, /^https:\/\/jup\.ag\/swap\?sell=So1/);
});

test('buttons: check a coin, see traps, ignore junk data', async () => {
  const h = harness(replay('fake-bonk').deps);
  await h.tap(`c:${FAKE}`);
  await h.tap(`t:${FAKE}`);
  await h.tap('c:not-an-address');
  await h.tap('zzz');
  const t = h.texts();
  assert.equal(t.length, 2);
  assert.match(t[0].text, /Hollow pool/);
});

test('per-user limit answers without spending API calls', async () => {
  const limiter = new UserLimiter(1);
  limiter.take(7);
  const h = harness(offline, limiter);
  await h.say('$BONK');
  assert.match(h.texts()[0].text, /Try again in \d+ second/);
});

test('API trouble gives a friendly message', async () => {
  const cg = new CoinGecko({ apiKey: 'x', retryDelayMs: 1, fetch: (async () => new Response('', { status: 429 })) as never });
  const h = harness({ cg, chain: null });
  await h.say('$BONK');
  assert.match(h.texts()[0].text, /busy right now/);
});

test('stays quiet in groups', async () => {
  const h = harness(offline);
  await h.say('hello everyone', 'group');
  assert.equal(h.texts().length, 0);
});

test('limiter frees up after the window', () => {
  let t = 0;
  const l = new UserLimiter(2, 1_000, () => t);
  assert.deepEqual([l.take(1), l.take(1), l.take(1), l.take(2)], [0, 0, 1, 0]);
  t = 1_001;
  assert.equal(l.take(1), 0);
});
