import type { Outcome } from './check.ts';
import { ATTRIBUTION, CURVE_DEXES, SOL_MINT } from './constants.ts';
import { usableDepth } from './score.ts';
import type { Candidate, CheckResult, ScoredPool, Warning } from './types.ts';
import { age, count, pct, plural, price, shortMint, usd } from './units.ts';
import { authorities } from './warnings.ts';

export type Button = { text: string; url: string } | { text: string; data: string };
export interface Reply { html: string; buttons: Button[][] }

/**
 * Coin names are chosen by strangers. Strip invisible and direction-changing characters,
 * break up links and mentions so Telegram does not make them tappable, then escape HTML.
 */
export function safe(s: string, max = 24): string {
  const clean = [...s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()];
  const cut = clean.length > max ? `${clean.slice(0, max - 1).join('')}…` : clean.join('');
  return (cut || '?').replace(/[.@:](?=\S)|(?<=^|\s)\/(?=\S)/g, '$&\u200b').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
/** Button labels are plain text, so only the clean-up applies. */
const label = (s: string, max = 14): string => safe(s, max).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export const jupiterUrl = (mint: string): string => `https://jup.ag/swap?sell=${SOL_MINT}&buy=${mint}`;
export const phantomUrl = (mint: string): string => `https://phantom.com/ul/v1/swap/?buy=${encodeURIComponent(`solana:101/address:${mint}`)}&sell=`;
export const chartUrl = (pool: string): string => `https://www.geckoterminal.com/solana/pools/${pool}`;

const withFooter = (body: string): string => `${body}\n\n${ATTRIBUTION}`;
const icon = (w: Warning): string => (w.severity === 'danger' ? '🔴' : w.severity === 'caution' ? '🟡' : 'ℹ️');
const pairOf = (p: ScoredPool): string => safe(p.pair, 28);
const ticker = (s: string): string => safe(s.replace(/^\$/, ''), 14);

const isOtherCoin = (p: ScoredPool): boolean => p.warnings.some((w) => w.code === 'OTHER_COIN');
const isTrap = (p: ScoredPool): boolean => !isOtherCoin(p) && p.warnings.some((w) => w.severity !== 'info');

/** Common, harmless-looking flags that should not push a more telling trap off the list. */
const PLAIN: ReadonlySet<string> = new Set(['THIN', 'NEW_POOL']);

/** Flagged pools other than the pick: worst warning first, then the most tempting (largest) ones. */
export function trapPools(r: CheckResult): ScoredPool[] {
  const dangers = (p: ScoredPool) => p.warnings.filter((w) => w.severity === 'danger' && !PLAIN.has(w.code)).length;
  const notJustThin = (p: ScoredPool) => p.warnings.filter((w) => w.severity !== 'info' && !PLAIN.has(w.code)).length;
  return r.pools.filter((p) => p !== r.best && isTrap(p)).sort((a, b) =>
    dangers(b) - dangers(a) || Math.sign(notJustThin(b)) - Math.sign(notJustThin(a)) || (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0));
}

/** One or two plain lines on why this pool was picked. Every number comes from the API response. */
export function whyLine(r: CheckResult): string {
  const b = r.best;
  const liq = b.liquidityUsd;
  const activity = [
    b.volume24hUsd !== null ? `${usd(b.volume24hUsd)} traded` : null,
    b.wallets24h !== null ? `by ${plural(b.wallets24h, 'wallet')}` : null,
  ].filter(Boolean).join(' ');
  const today = activity ? `${activity} in 24h` : '';
  const facts = [liq !== null ? `${usd(liq)} liquidity` : null, today].filter(Boolean).join(' and ');
  if (r.pools.length === 1) return `The only pool we found for this coin: ${facts}.`;
  const biggest = r.pools.reduce((x, y) => ((y.liquidityUsd ?? 0) > (x.liquidityUsd ?? 0) ? y : x));
  const bait = biggest !== b ? biggest.warnings.find((w) => w.severity === 'danger') : undefined;
  const baitLine = bait ? ` A pool on ${safe(biggest.dexName)} shows ${usd(biggest.liquidityUsd ?? 0)}, but it is flagged: ${bait.title.toLowerCase()}.` : '';
  const deepest = r.pools.reduce((x, y) => (usableDepth(y) > usableDepth(x) ? y : x));
  if (deepest === b) {
    return (r.level === 'ok'
      ? `Deepest pool with ${facts}. That usually means the lowest slippage.`
      : `Deepest pool we found, with ${facts}.`) + baitLine;
  }
  const flaw = deepest.warnings[0];
  const reason = flaw?.code === 'OTHER_COIN' || flaw?.code === 'ODD_PAIR'
    ? `is paired with ${ticker(deepest.counter.symbol)}, not SOL or USDC`
    : flaw
      ? `is flagged: ${flaw.title.toLowerCase()}`
      : deepest.wallets24h !== null ? `had only ${plural(deepest.wallets24h, 'wallet')} trading` : 'trades less';
  return `Best mix of size and real trading: ${facts}. The deepest pool (${usd(deepest.liquidityUsd ?? 0)} on ${safe(deepest.dexName)}) ${reason}.`;
}

const foreignLine = (r: CheckResult, n: number): string =>
  `ℹ️ ${plural(n, 'pool')} ${n === 1 ? 'is' : 'are'} for other coins, with ${ticker(r.token.symbol)} only as the payment side.`;

function tokenLines(r: CheckResult): string[] {
  const { mint, freeze } = authorities(r.token, r.chain);
  const good: string[] = [];
  if (mint === false) good.push('minting off');
  if (freeze === false) good.push('freeze off');
  if (r.token.top10Pct !== null && !r.tokenWarnings.some((w) => w.code === 'TOP10')) good.push(`top 10 hold ${pct(r.token.top10Pct)}`);
  const unknown: string[] = [];
  if (mint === null) unknown.push('minting');
  if (freeze === null) unknown.push('freeze');
  if (r.token.top10Pct === null) unknown.push('top holders');
  const lines = r.tokenWarnings.map((w) => `${icon(w)} <b>${w.title}.</b> ${safeLine(w.line)}`);
  if (good.length) lines.push(`🟢 OK: ${good.join(', ')}`);
  if (unknown.length) lines.push(`⚪ No data yet: ${unknown.join(', ')}`);
  return lines;
}

const safeLine = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\p{Cf}/gu, '');

function header(r: CheckResult): string {
  const t = r.token;
  const p = r.anchor.priceUsd ?? r.best.priceUsd;
  const same = t.name.toLowerCase() === t.symbol.toLowerCase();
  return `<b>${safe(t.name)}</b>${same ? '' : ` (${ticker(t.symbol)})`}${p ? ` · ${price(p)}` : ''}\n<code>${t.address}</code>${
    r.hiddenTwins ? `\nℹ️ ${plural(r.hiddenTwins, 'other coin')} with this name ${r.hiddenTwins === 1 ? 'has' : 'have'} almost no liquidity, so we skipped ${r.hiddenTwins === 1 ? 'it' : 'them'}.` : ''}`;
}

const HEAD = { ok: '✅ <b>Best pool:', caution: '🟡 <b>Best pool, with care:', danger: '🔴 <b>Risky. Best pool we found:' } as const;

export function formatCheck(r: CheckResult): Reply {
  const b = r.best;
  const parts: string[] = [header(r)];

  const why = [`${HEAD[r.level]} ${safe(b.dexName)} · ${pairOf(b)}</b>`, whyLine(r)];
  const meta = [`Score ${b.score.total}/100`];
  if (b.ageHours !== null) meta.push(`first seen ${age(b.ageHours)} ago`);
  why.push(meta.join(' · '));
  if (isOtherCoin(b)) why.push(`ℹ️ Paired with ${ticker(b.counter.symbol)}, not SOL or USDC, so most people need an extra swap.`);
  else if (b.side === 'quote') why.push(`ℹ️ ${ticker(r.token.symbol)} is the second coin in this pair, so charts may look upside down.`);
  if (CURVE_DEXES.has(b.dexId)) {
    why.push(`ℹ️ Still on its launch curve${r.curvePct !== null ? ` (${pct(r.curvePct)} filled)` : ''}. It has not reached a normal pool yet.`);
  }
  for (const w of b.warnings.filter((x) => x.code !== 'OTHER_COIN')) why.push(`${icon(w)} <b>${w.title}.</b> ${safeLine(w.line)}`);
  parts.push(why.join('\n'));

  parts.push(['<b>Coin check</b>', ...tokenLines(r)].join('\n'));

  const traps = trapPools(r);
  const others = r.pools.length - 1;
  const foreign = r.pools.filter((p) => p !== r.best && isOtherCoin(p)).length;
  if (others > 0) {
    const scope = `${count(others)} other${r.truncated ? ' top' : ''} pool${others === 1 ? '' : 's'} checked`;
    const note = foreign ? `\n${foreignLine(r, foreign)}` : '';
    if (traps.length) {
      const lines = traps.slice(0, 3).map((p) => {
        const w = p.warnings[0]!;
        return `${icon(w)} ${safe(p.dexName)} · ${pairOf(p)}: <b>${w.title}.</b> ${safeLine(w.line)}`;
      });
      parts.push([`<b>Pools to skip</b> (${count(traps.length)} flagged, ${scope})`, ...lines].join('\n') + note);
    } else parts.push(foreign === others ? `${scope}.${note}` : `🟢 ${scope}, none flagged.${note}`);
  }

  const rows: Button[][] = [];
  if (!r.tokenWarnings.some((w) => w.code === 'HONEYPOT')) {
    rows.push([{ text: r.level === 'danger' ? '⚠️ Swap on Jupiter (risky)' : 'Swap on Jupiter', url: jupiterUrl(r.token.address) }]);
    rows.push([{ text: 'Open in Phantom', url: phantomUrl(r.token.address) }, { text: 'Pool chart', url: chartUrl(b.address) }]);
  } else rows.push([{ text: 'Pool chart', url: chartUrl(b.address) }]);
  if (r.listedTwin) rows.unshift([{ text: `Check the listed ${label(r.listedTwin.symbol)} instead`, data: `c:${r.listedTwin.address}` }]);
  if (traps.length > 3) rows.push([{ text: `See more flagged pools (${traps.length})`, data: `t:${r.token.address}` }]);
  return { html: withFooter(parts.join('\n\n')), buttons: rows };
}

export function formatTraps(r: CheckResult): Reply {
  const traps = trapPools(r);
  const shown = traps.slice(0, 12);
  const lines = shown.map((p) => {
    const bad = p.warnings.filter((w) => w.severity !== 'info');
    const more = bad.length > 1 ? ` Also: ${bad.slice(1).map((w) => w.title.toLowerCase()).join(', ')}.` : '';
    return `${icon(bad[0]!)} ${safe(p.dexName)} · ${pairOf(p)}: <b>${bad[0]!.title}.</b> ${safeLine(bad[0]!.line)}${more}`;
  });
  const left = traps.length - shown.length;
  if (left > 0) lines.push(`…and ${count(left)} more.`);
  const foreign = r.pools.filter(isOtherCoin).length;
  if (foreign) lines.push(foreignLine(r, foreign));
  const head = traps.length ? `<b>Flagged pools for ${ticker(r.token.symbol)}</b>` : `No flagged pools for ${ticker(r.token.symbol)} right now.`;
  return { html: withFooter([head, ...lines].join('\n')), buttons: [[{ text: 'Back to best pool', data: `c:${r.token.address}` }]] };
}

function candidateLine(c: Candidate, i: number): string {
  const stats = [
    c.liquidityUsd !== null ? `${usd(c.liquidityUsd)} liquidity` : null,
    c.volume24hUsd !== null ? `${usd(c.volume24hUsd)} traded in 24h` : null,
  ].filter(Boolean).join(', ');
  return `${i + 1}. <b>${ticker(c.symbol)}</b> · ${safe(c.name)} · <code>${shortMint(c.address)}</code>\n${c.coingeckoId ? '🟢 Listed on CoinGecko' : '⚪ Not listed on CoinGecko'}${stats ? ` · ${stats}` : ''}`;
}

export function formatOutcome(o: Outcome): Reply {
  switch (o.kind) {
    case 'check': return formatCheck(o.result);
    case 'pick': {
      const { candidates, elsewhere, query } = o.resolution;
      const q = ticker(query);
      const intro = elsewhere
        ? `⚠️ The well-known <b>${safe(elsewhere.name)}</b> (${ticker(elsewhere.symbol)}) is not a Solana coin. These only share the name:`
        : candidates.length > 1 ? `Several coins match <b>${q}</b>. Copycats are common, so check the address before you pick.` : `Closest match for <b>${q}</b>. Is this the one?`;
      return {
        html: withFooter([intro, ...candidates.map(candidateLine)].join('\n\n')),
        buttons: candidates.map((c, i) => [{
          text: `${i + 1}. ${label(c.symbol)} · ${shortMint(c.address)}${c.liquidityUsd !== null ? ` · ${usd(c.liquidityUsd)}` : ''}`,
          data: `c:${c.address}`,
        }]),
      };
    }
    case 'none': return {
      html: withFooter(o.elsewhere
        ? `<b>${safe(o.elsewhere.name)}</b> is not a Solana coin, and we found no Solana pools under that name.`
        : `No Solana coin found for <b>${ticker(o.query)}</b>. Check the spelling, or paste the coin's address.`),
      buttons: [],
    };
    case 'nopools': return { html: withFooter(`No pools found for <code>${shortMint(o.address)}</code>. It may not be a coin, or it has no trading pool yet.`), buttons: [] };
    case 'sol': return { html: "That's SOL, the coin you pay with. Send me the coin you want to <b>buy</b>, like <code>BONK</code>.", buttons: [] };
    case 'evm': return { html: "That looks like an Ethereum-style address. I only check <b>Solana</b> coins.", buttons: [] };
    case 'unknown': return { html: "I didn't get that. Send a Solana coin address or a ticker, like <code>$BONK</code>.", buttons: [] };
  }
}

export const START: Reply = {
  html: "👋 I'm <b>Poolwise</b>. I find the best pool to trade a Solana coin and warn you about the bad ones.\nSend me a ticker like <code>$BONK</code>, or paste a coin's address.\nYou trade in your own wallet. I never ask for keys or seed phrases.",
  buttons: [],
};

export const helpReply = (siteUrl?: string): Reply => ({
  html: [
    '<b>How to use Poolwise</b>',
    '1. Send a ticker (<code>$JUP</code>), a name, or a coin address.',
    '2. Read the best pool, the coin check, and the pools to skip.',
    '3. Tap a button to trade. You sign in your own wallet.',
    '',
    '🔴 serious risk · 🟡 be careful · 🟢 fine · ⚪ no data',
    'Jupiter and Phantom choose the final route, so a swap can use more than one pool.',
    'Warnings are hints from live data, not financial advice. A coin with no warnings can still go to zero.',
    '',
    ATTRIBUTION,
  ].join('\n'),
  buttons: siteUrl ? [[{ text: 'Read the guide', url: `${siteUrl}/docs` }]] : [],
});

export const BUSY: Reply = { html: 'Price data is busy right now. Please try again in a minute.', buttons: [] };
export const FAILED: Reply = { html: 'Something went wrong on our side. Please try again in a minute.', buttons: [] };
export const slowDown = (seconds: number): Reply => ({ html: `Easy there. Try again in ${plural(seconds, 'second')}.`, buttons: [] });
