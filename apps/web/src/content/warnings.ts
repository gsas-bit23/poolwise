export interface WarningDoc { name: string; means: string; todo: string }

/** User-facing meaning of each warning. Names match what the bot prints (checked by a test). */
export const POOL_WARNINGS: WarningDoc[] = [
  { name: 'Hollow pool', means: 'The pool looks big, but almost all of it is the coin itself. Less than 1% is SOL, USDC or whatever the coin trades against.', todo: 'Skip it. There is almost nothing to sell into.' },
  { name: 'Little cash inside', means: 'Less than 5% of the pool is SOL or USDC. New launch-curve coins start like this.', todo: 'Check the dollar amount in the warning. All sellers together cannot take out more than that.' },
  { name: 'Thin pool', means: 'Less than $5,000 in the pool, or less than 1% of what the best pool holds.', todo: 'Use the best pool. In a thin one, your own trade moves the price against you.' },
  { name: 'Liquidity almost gone', means: 'A lot was traded today, but less than $5,000 is left in the pool.', todo: 'Stay out. You may not be able to sell.' },
  { name: 'Ghost pool', means: 'The pool shows $10,000 or more, but fewer than 10 wallets traded in it in 24 hours.', todo: 'Ask why nobody uses it. Pick a pool with real traders.' },
  { name: 'Odd volume', means: 'The 24-hour volume is 20 times the pool size or more.', todo: 'Do not read high volume as high interest. It can be bots or fake trades.' },
  { name: 'Few real traders', means: 'Each wallet made 20 or more trades on average.', todo: 'Treat the activity as bots until you see more wallets.' },
  { name: 'Price is off', means: 'The price here is 5% or more away from the coin\'s main pool.', todo: 'Skip it. You would overpay, or the price is out of date.' },
  { name: 'Brand new', means: 'The pool is less than 24 hours old.', todo: 'Go small or wait. There is no track record yet.' },
  { name: 'Unusual pair', means: 'The coin trades against something other than SOL, USDC or USDT.', todo: 'Expect an extra swap, which costs a little more.' },
  { name: 'Another coin\'s pool', means: 'Your coin is only the payment side. The pool is for buying a different coin.', todo: 'Ignore it if you want to buy the coin you searched for.' },
];

export const COIN_WARNINGS: WarningDoc[] = [
  { name: 'Can be frozen', means: 'Someone still holds the freeze authority and can lock the coin in your wallet.', todo: 'Avoid it for meme coins. Some official coins, like USDC, keep this on by design.' },
  { name: 'More can be minted', means: 'Someone still holds the mint authority and can create more coins.', todo: 'Avoid it for meme coins. New supply pushes the price down.' },
  { name: 'Few big holders', means: 'The top 10 wallets hold 50% or more of the coin.', todo: 'Look at who they are. Exchanges and pools are normal, private wallets are a risk.' },
  { name: 'Not the listed coin', means: 'CoinGecko lists a different coin with the same ticker.', todo: 'Compare the addresses. The bot gives you a button to check the listed one.' },
  { name: 'Honeypot', means: 'CoinGecko flags the coin as one you may be able to buy but not sell.', todo: 'Do not buy. The bot removes the trade buttons.' },
  { name: 'Transfer fee', means: 'The coin takes a cut every time it moves.', todo: 'Count the fee twice: once when you buy and once when you sell.' },
  { name: 'Coins can be taken', means: 'A special wallet can move or burn this coin in any wallet, including yours.', todo: 'Only hold it if you trust the company behind it.' },
];
