// Captures real bot replies for the website. Usage: node scripts/capture-examples.ts <fresh pump.fun mint>
import { writeFileSync } from 'node:fs';
import { formatOutcome, lookup, type CheckResult } from '@poolwise/core';
import { depsFromEnv } from '../apps/bot/src/deps.ts';

const fresh = process.argv[2];
if (!fresh) throw new Error('usage: capture-examples.ts <fresh pump.fun mint>');
const COPYCAT = 'BonkUg9t46HnxF4erZzmnB4Ae6oEcDS4V66zqUoUhwWY';
const deps = depsFromEnv();

async function capture(tab: string, input: string) {
  const o = await lookup(deps, input);
  if (o.kind !== 'check') throw new Error(`${input}: ${o.kind}`);
  const { html, buttons } = formatOutcome(o);
  return { result: o.result, reply: { tab, input, html, buttons: buttons.map((row) => row.map((b) => b.text)) } };
}
const facts = (r: CheckResult) => ({
  address: r.token.address, symbol: r.token.symbol, dex: r.best.dexName, pair: r.best.pair, shownUsd: r.best.liquidityUsd,
  cashUsd: r.best.counterSideUsd, cashSymbol: r.best.counter.symbol, wallets24h: r.best.wallets24h, score: r.best.score.total,
});
const [real, copy, pump] = [await capture('$BONK', '$BONK'), await capture('A copycat', COPYCAT), await capture('A new coin', fresh)];
writeFileSync(new URL('../apps/web/src/data/examples.json', import.meta.url), `${JSON.stringify({
  capturedAt: new Date().toISOString(), replies: [real.reply, copy.reply, pump.reply], compare: { real: facts(real.result), copycat: facts(copy.result) },
}, null, 2)}\n`);
console.log('captured');
