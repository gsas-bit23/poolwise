import { createBot } from './bot.ts';
import { depsFromEnv } from './deps.ts';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is not set. Create a bot with @BotFather and add the token to .env.');
  process.exit(1);
}
const bot = createBot({ token, deps: depsFromEnv(), siteUrl: process.env.NEXT_PUBLIC_SITE_URL || undefined });
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => void bot.stop());
await bot.api.setMyCommands([
  { command: 'start', description: 'What Poolwise does' },
  { command: 'help', description: 'How to read a reply' },
]);
await bot.start({ allowed_updates: ['message', 'callback_query'], onStart: (me) => console.log(`poolwise-bot running as @${me.username}`) });
