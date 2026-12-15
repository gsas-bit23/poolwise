// Prints the exact Telegram reply for an input, using the same code as the bot.
// Usage: npm run check -- <mint | ticker | name> [--traps] [--html] [--json]
import { BUSY, CoinGeckoError, formatOutcome, formatTraps, lookup, type Reply } from '@poolwise/core';
import { depsFromEnv } from './deps.ts';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const text = args.filter((a) => !a.startsWith('--')).join(' ');
if (!text) {
  console.error('Usage: npm run check -- <mint | ticker | name> [--traps] [--html] [--json]');
  process.exit(1);
}

const plain = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

let reply: Reply;
try {
  const o = await lookup(depsFromEnv(), text);
  reply = flags.has('--traps') && o.kind === 'check' ? formatTraps(o.result) : formatOutcome(o);
} catch (e) {
  if (!(e instanceof CoinGeckoError)) throw e;
  console.error(e.message);
  reply = BUSY;
}
if (flags.has('--json')) console.log(JSON.stringify(reply, null, 2));
else {
  console.log(flags.has('--html') ? reply.html : plain(reply.html));
  for (const row of reply.buttons) console.log(row.map((b) => `[ ${b.text} ] ${'url' in b ? b.url : `(callback ${b.data})`}`).join('\n'));
}
