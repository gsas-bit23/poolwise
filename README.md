# Poolwise

**Find the right Solana pool for a coin. Skip the traps.**

One coin can trade in hundreds of pools across many exchanges. Some are deep. Some are empty, mispriced or fake. Poolwise is a free Telegram bot that checks a coin's busiest pools, names the best one, says why in plain words, and flags the ones to avoid. The website has a live box that gives the same answer without Telegram.

![Poolwise landing page](docs/landing.png)

| Copycat caught | Best pool for BONK | In the Telegram bot |
|---|---|---|
| ![Try it box flagging a copycat Bonk](docs/try-copycat.png) | ![Try it box picking the best BONK pool](docs/try-bonk.png) | ![Bot reply for the copycat Bonk (real reply, redrawn from the demo video)](docs/bot-copycat.png) |

## A real example

Two different coins are called Bonk. This is the reply for the one that is *not* listed on CoinGecko (captured 15 December 2026, buttons left out):

```
🔴 Risky. Best pool we found: Raydium (CLMM) · Bonk/USDC
The only pool we found for this coin: $1.73M liquidity and under $1 traded by 1 wallet in 24h.
Score 0/100 · first seen 9 months ago
🔴 Hollow pool. Shows $1.73M, but only $5 of that is USDC. The rest is the coin itself, so there is almost nothing to sell into.
```

## What it does

- Takes a ticker (`$BONK`), a name, a coin address, a pool address, or a link that contains one.
- Shows a pick list when several coins share a name, and says so when the famous coin is not on Solana at all.
- Ranks up to 40 of the coin's busiest pools with a [documented score](docs/TECHNICAL.md#scoring).
- Flags traps, each with the number behind it: hollow, thin, drained, ghost, bot-traded, mispriced and brand new pools.
- Checks the coin: mint and freeze authority, top 10 holders, transfer fee, honeypot flag, look-alike of a listed coin.
- Opens the swap in **your own wallet** through Jupiter or Phantom. Poolwise never asks for, creates or stores keys.

## Quick start

Needs Node.js 22.18 or newer.

```bash
npm install
cp .env.example .env    # then fill in the values
npm run check -- BONK   # prints the exact bot reply, no Telegram token needed
npm run bot             # starts the Telegram bot
```

| Variable | Needed for |
| --- | --- |
| `COINGECKO_API_KEY` | Everything, including the website's live box. Pro API key (Analyst plan or higher). Server-side only |
| `TELEGRAM_BOT_TOKEN` | Running the bot |
| `HELIUS_API_KEY` | Optional. Reads the coin's mint account on Solana |
| `NEXT_PUBLIC_BOT_USERNAME` | Optional. Website button target, set at build time |
| `NEXT_PUBLIC_SITE_URL` | Optional. Guide link in `/help` and website share links |

```bash
npm test             # unit and bot tests, offline
npm run test:live    # BONK, JUP and a fresh pump.fun coin against the live API
npm run web:dev      # website on localhost:3000, reads the keys from your shell
npm run web:build && npm run web:start   # production build
```

## How CoinGecko API is used

CoinGecko is the source of every price, pool and holder number. All calls go to `pro-api.coingecko.com/api/v3`.

| Endpoint | What it drives |
| --- | --- |
| `/onchain/networks/solana/tokens/{address}/pools` | The pool list: liquidity, 24h volume, trades, unique traders, age, price, exchange |
| `/onchain/networks/solana/pools/multi/{addresses}?include_composition=true` | How much of each pool is real SOL or USDC. Drives usable depth and the hollow pool warning |
| `/onchain/networks/solana/tokens/{address}/info` | Holder concentration, mint and freeze authority, honeypot flag, CoinGecko listing |
| `/onchain/networks/solana/tokens/{address}` | Launch-curve progress for coins that have not graduated |
| `/onchain/networks/solana/tokens/multi/{addresses}` | Liquidity and volume in the pick list |
| `/onchain/networks/solana/pools/{address}` | Turns a pasted pool address into its coin |
| `/onchain/search/pools?network=solana` | Finds coins by ticker or name, and listed look-alikes |
| `/search` and `/coins/{id}` | Finds the CoinGecko-listed coin and its Solana address |
| `/onchain/networks/solana/new_pools` | Finds the newest pump.fun coin for the website's live box and the live test |

## How Solana is used

- Covers Solana pools on every exchange CoinGecko tracks, including Raydium, Orca, Meteora, PumpSwap and pump.fun.
- A Solana on-chain reader (Helius RPC, `getAccountInfo`) reads the coin's mint account: mint authority, freeze authority, and the Token-2022 transfer fee and permanent delegate. It fills in when the API has no value yet.
- Trades are non-custodial. Buttons prefill a SOL swap on Jupiter or in Phantom, and the user signs in their own wallet.

## More

[docs/TECHNICAL.md](docs/TECHNICAL.md) covers the architecture, scoring formula, every threshold, caching, limits and deployment.

Poolwise gives hints from live data, not financial advice.

Data by Coingecko API
