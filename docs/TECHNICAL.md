# Technical notes

## Layout

```
packages/core   API client, scoring, warnings, reply text. No Telegram code.
apps/bot        grammY bot (long polling) and the command-line harness
apps/web        Next.js site: static pages plus one API route for the live box
scripts         Fixture recorder and website example capture
```

The bot and `npm run check` call the same `lookup()` and `formatOutcome()`, so the harness prints exactly what Telegram would receive. The website's API route calls them too. Node runs the TypeScript files directly, so there is no build step for the bot.

## One check, step by step

1. `parseInput` finds a Solana address (also inside a link) or treats short text as a ticker or name.
2. A ticker goes to `/search` and `/onchain/search/pools` together. Exact symbol or name matches are kept. Listed coins come first, by market cap rank. Unlisted coins under $1,000 of liquidity are left out when a better match exists, and the reply says how many. If one candidate is left it is checked directly, otherwise the user picks.
3. In parallel: pools page 1, token info, and the on-chain mint account. Page 2 follows when page 1 is full (20 pools). That covers the 40 pools CoinGecko ranks highest by liquidity and volume.
4. One composition call adds the USD value of each side of every pool.
5. Pools are scored, the winner is picked, warnings are attached.
6. Unlisted coins get one more search for a listed coin with the same ticker. Coins on a launch curve get one more call for curve progress.

A typical check costs 4 API calls by address and about 8 by ticker.

If token info, composition, page 2, the look-alike search or the on-chain read fails, the check continues without it. Missing authority and holder values are shown as "No data yet", never as safe.

## Scoring

Points add up to 100. `log(x, a, b)` is 0 at `a`, 1 at `b`, and linear on a log scale between.

| Part | Points | Formula |
| --- | --- | --- |
| Depth | 45 | `log(usable depth, $1K, $1M)` |
| Volume | 20 | `log(min(24h volume, 10 x usable depth), $1K, $1M)` |
| Wallets | 10 | `log(unique traders in 24h, 10, 1,000)` |
| Age | 10 | `log(hours, 1, 720)` |
| Price match | 15 | Full within 1% of the main pool, 0 at 5% or more. 0 when there is no second pool to compare with |

**Usable depth** is twice the smaller side of the pool, capped at the liquidity shown. A pool with $1.7M of its own coin and $5 of USDC has a usable depth of $10. Without composition data, the liquidity shown is used.

| Deduction | Points |
| --- | --- |
| Not paired with SOL, USDC or USDT | 20 |
| Price is off, serious | 25 |
| Hollow pool, odd volume, few real traders or ghost pool, serious | 15 each |
| The same four, caution level | 7 each |

**Main pool** (the price reference) is the pool with the most usable depth among SOL, USDC and USDT pools with at least 20 traders in 24h. When three or more such pools exist, one priced 5% or more away from their median is skipped. Fallbacks, in order: any SOL/USDC/USDT pool with a price, any pool with a price.

**Headline.** 🔴 when the best pool or the coin has a serious warning, or the best score is under 25. 🟡 when the best pool has a caution, or a listed coin shares the ticker. ✅ otherwise. Other coin-level cautions appear under "Coin check" and do not change the headline.

## Warning thresholds

Defined in `packages/core/src/constants.ts`. A value the API did not return never triggers a warning.

| Warning | Caution 🟡 | Serious 🔴 |
| --- | --- | --- |
| Little cash inside / Hollow pool | Other side under 5% of the pool | Under 1%, except on launch curves. Pools showing under $5K are skipped unless on a curve |
| Thin pool | Under $5K, or under 1% of the best pool | Under $1K |
| Odd volume | 24h volume at least $10K and 20x liquidity | 100x. Named "Liquidity almost gone" when under $5K is left |
| Ghost pool | $10K or more shown, under 10 traders, at least 24h old | $100K or more and under 5 traders |
| Few real traders | At least 100 trades and 20 per wallet | 50 per wallet |
| Price is off | 5% from the main pool | 20% |
| Brand new | Under 24h old | |
| Few big holders | Top 10 hold 50% | 80%, unlisted coins only |
| Can be frozen, More can be minted, Coins can be taken | Coin is listed on CoinGecko | Coin is not listed |
| Transfer fee | Any fee | 10% or more |
| Not the listed coin | Same ticker as a listed coin | |
| Honeypot | | CoinGecko says yes. Swap buttons are removed |

Labels without a warning level: "Unusual pair" and "Another coin's pool" (the checked coin is the quote side).

Thresholds were set by sampling trending, top and new Solana pools on 15 December 2026. Median trending pool: volume 2.9x liquidity, 5 trades per wallet.

## Website

`/` and `/docs` are prerendered. The live box on the home page calls one server route.

### `GET /api/check`

| Query | Result |
| --- | --- |
| `?q=<address, ticker, name or link>` | Same answer as sending that text to the bot |
| `?q=<address>&view=traps` | The "See more flagged pools" list |
| `?new=1` | Checks the newest pump.fun coin in `new_pools` |

The answer is `{ kind, lines, buttons }`. `lines` is the bot reply split into plain strings, each marked as normal, bold or code. `buttons` holds either a link (Jupiter, Phantom, GeckoTerminal) or a follow-up check.

| Status | `kind` | When |
| --- | --- | --- |
| 200 | `check`, `traps`, `pick`, `none`, `nopools`, `sol`, `evm`, `unknown` | Answered. Text that is not a coin gets `unknown` |
| 400 | `invalid` | Empty, over 200 characters, or `view=traps` without an address |
| 403 | `invalid` | Called by a page on another site |
| 429 | `limited` | Over the limit. `Retry-After` is set |
| 503 | `busy` | CoinGecko returned 429, 5xx or timed out, or our own per-minute cap was reached |
| 503 | `off` | `COINGECKO_API_KEY` is missing or was refused |
| 500 | `error` | Anything else |

Every status carries a readable message in `lines`.

- **Keys** are read on the server at request time. They are never in a response, a log line or the browser bundle.
- **Coin names** are chosen by strangers. The server turns the bot's HTML into strings and React prints them as text, so there is no HTML injection anywhere on the site.
- **Rate limit** is 12 requests a minute per address. The last `x-forwarded-for` entry is used, and IPv6 addresses share one counter per /64. Counters and caches live in memory, so on Vercel they are per instance. Add a Vercel Firewall rule for a hard global limit.

### Motion

- Server HTML is always the final state. A one-line script in `<head>` adds the `motion` class only when scripts run and the visitor has not asked for reduced motion. All hiding depends on that class, and CSS shows everything after five seconds if the scripts never arrive.
- Headline, reveals, hover and water are CSS. Light on the water is one 20 KB texture drawn twice and moved with transforms.
- GSAP is loaded after hydration for the example chat and the pool comparison. Both pause when off screen. The example chat also pauses on hover and focus, and has a stop button.
- Example replies and pool numbers come from `apps/web/src/data/examples.json`, which holds captured output only.

## Limits and caching

| What | Value |
| --- | --- |
| Pools, composition, launch progress | cached 45 s |
| Search, pick-list totals | cached 60 s |
| Token info, mint account, pool lookup | cached 5 min |
| Coin details | cached 1 h |
| Website answers | cached 45 s on the server, 30 s at Vercel's edge |
| Telegram user | 8 requests per minute |
| Website visitor | 12 requests per minute |
| All users together | 200 CoinGecko requests per minute for the bot, 120 per website instance |

Caches live in memory and share in-flight requests. Failed calls are not cached. A 429, 5xx or timeout is retried once (honouring `Retry-After` up to 3 s), then the user sees "Price data is busy right now".

## Safety

- The code has no signing, key generation or key storage. Trade buttons are plain links.
- Jupiter link: `https://jup.ag/swap?sell=<SOL mint>&buy=<mint>`. The older `/swap/SOL-<mint>` form opened with USDC instead of the requested coin when tested, so it is not used.
- Phantom link: the documented `https://phantom.com/ul/v1/swap/` universal link, meant for phones.
- Coin names are untrusted. Control and direction-changing characters are removed, links and mentions are broken up, and HTML is escaped.
- Error logs contain status codes only, never URLs or keys.

## Known limits

- Volume and trader counts are what the API reports. Careful wash trading across many wallets can still look real.
- "First seen" is the pool creation time reported by the API, which can be later than the true date for old pools.
- Top 10 holders can include exchanges, pools and locked wallets.
- Jupiter and Phantom choose their own route, so a swap may not go only through the recommended pool.

## Tests

```bash
npm run typecheck
npm test            # offline: scoring, warnings, input, formatting, replayed API answers, bot updates, website API route
npm run test:live   # needs COINGECKO_API_KEY
```

Fixtures in `packages/core/test/fixtures` are trimmed live answers. Record one with `node --env-file=.env scripts/record-fixture.ts <mint or ticker> <name>`.

## Deploy

**Bot (pm2).** Put the variables in `.env` at the repo root, then:

```bash
npm ci
pm2 start ecosystem.config.cjs   # process name: poolwise-bot
pm2 logs poolwise-bot
```

Telegram allows one long-polling process per token, so keep a single instance.

**Website (Vercel).** A normal Next.js build. The project root is the repo root and `vercel.json` sets the build. Add `COINGECKO_API_KEY` (and optionally `HELIUS_API_KEY`) to the project's environment variables. Without it the pages work and the live box says it is switched off.

```bash
vercel deploy --environment preview --build-env NEXT_PUBLIC_BOT_USERNAME=<username>
```

Vercel makes the first deployment of a new project a Production one and refuses a preview before that. `vercel build` checks the build without deploying.

Without `NEXT_PUBLIC_BOT_USERNAME` the Telegram button stays inactive instead of linking to a bot we do not own. Refresh the website examples with `node --env-file=.env scripts/capture-examples.ts <fresh pump.fun mint>`.
