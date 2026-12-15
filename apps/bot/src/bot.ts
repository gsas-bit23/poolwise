import { Bot, GrammyError, InlineKeyboard, type Context } from 'grammy';
import {
  BUSY, CoinGeckoError, FAILED, START, checkMint, formatOutcome, formatTraps, helpReply, isSolanaAddress, lookup, slowDown,
  type Deps, type Outcome, type Reply,
} from '@poolwise/core';
import { UserLimiter } from './ratelimit.ts';

export interface BotOptions { token: string; deps: Deps; siteUrl?: string; limiter?: UserLimiter; botInfo?: Bot['botInfo'] }

export function keyboard(r: Reply): InlineKeyboard {
  return InlineKeyboard.from(r.buttons.map((row) => row.map((b) => ('url' in b ? InlineKeyboard.url(b.text, b.url) : InlineKeyboard.text(b.text, b.data)))));
}

const options = (r: Reply) => ({
  parse_mode: 'HTML' as const,
  link_preview_options: { is_disabled: true },
  ...(r.buttons.length ? { reply_markup: keyboard(r) } : {}),
});

export function createBot({ token, deps, siteUrl, limiter = new UserLimiter(), botInfo }: BotOptions): Bot {
  const bot = new Bot(token, botInfo ? { botInfo } : undefined);
  const send = (ctx: Context, r: Reply) => ctx.reply(r.html, options(r));

  /** Runs one data request for a user: rate limit, typing hint, friendly errors. */
  async function answer(ctx: Context, work: () => Promise<Reply>): Promise<void> {
    const wait = limiter.take(ctx.from?.id ?? ctx.chat?.id ?? 0);
    if (wait) { await send(ctx, slowDown(wait)); return; }
    await ctx.replyWithChatAction('typing').catch(() => {});
    let reply: Reply;
    try {
      reply = await work();
    } catch (e) {
      const busy = e instanceof CoinGeckoError && e.kind === 'busy';
      console.error('check failed:', e instanceof Error ? e.message : 'unknown error');
      reply = busy ? BUSY : FAILED;
    }
    await send(ctx, reply);
  }

  const chat = bot.chatType('private');
  chat.command('start', (ctx) => send(ctx, START));
  chat.command('help', (ctx) => send(ctx, helpReply(siteUrl)));
  chat.on('message:text', async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith('/')) { await send(ctx, formatOutcome({ kind: 'unknown' })); return; }
    await answer(ctx, async () => formatOutcome(await lookup(deps, text)));
  });
  chat.on('message', (ctx) => send(ctx, formatOutcome({ kind: 'unknown' })));

  bot.on('callback_query:data', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const [action, mint = ''] = ctx.callbackQuery.data.split(':');
    if ((action !== 'c' && action !== 't') || !isSolanaAddress(mint)) return;
    await answer(ctx, async () => {
      const o: Outcome = await checkMint(deps, mint);
      return action === 't' && o.kind === 'check' ? formatTraps(o.result) : formatOutcome(o);
    });
  });

  bot.catch((err) => {
    const e = err.error;
    console.error('update failed:', e instanceof GrammyError ? `${e.method} ${e.error_code} ${e.description}` : e instanceof Error ? e.message : 'unknown');
  });
  return bot;
}
