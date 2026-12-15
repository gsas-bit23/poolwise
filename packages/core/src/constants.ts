export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';

/** Coins a trader normally pays with. A pool against one of these is a "direct" pool. */
export const PAY_MINTS: ReadonlySet<string> = new Set([SOL_MINT, USDC_MINT, USDT_MINT]);

/** DEX ids whose pools are launch curves, before the coin moves to a normal pool. */
export const CURVE_DEXES: ReadonlySet<string> = new Set([
  'pump-fun', 'letsbonk-fun', 'raydium-launchlab', 'meteora-dbc', 'bags-fm', 'boop-fun', 'moonshot', 'moonit', 'wavebreak',
]);

/** Every threshold used by the warnings. docs/TECHNICAL.md mirrors this table. */
export const T = {
  thinUsd: 5_000,
  thinDangerUsd: 1_000,
  thinShareOfBest: 0.01,
  oneSidedCaution: 0.05,
  oneSidedDanger: 0.01,
  volLiqCaution: 20,
  volLiqDanger: 100,
  volMinUsd: 10_000,
  newPoolHours: 24,
  priceOffCaution: 0.05,
  priceOffDanger: 0.2,
  tradesPerWalletMinTrades: 100,
  tradesPerWalletCaution: 20,
  tradesPerWalletDanger: 50,
  ghostMinUsd: 10_000,
  ghostWallets: 10,
  ghostDangerUsd: 100_000,
  ghostDangerWallets: 5,
  ghostMinAgeHours: 24,
  top10Caution: 50,
  top10Danger: 80,
  transferFeeDangerBps: 1_000,
  anchorMinWallets: 20,
  dustUsd: 1_000,
  /** A coin outside Solana counts as well known up to this market cap rank. */
  knownRank: 1_000,
  /** Below this score the best pool is called risky, whatever its flags. */
  riskyScore: 25,
} as const;

export const ATTRIBUTION = 'Data by Coingecko API';
