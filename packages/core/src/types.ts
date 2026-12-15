export type Severity = 'danger' | 'caution' | 'info';

export type WarningCode =
  | 'ONE_SIDED' | 'THIN' | 'ODD_VOLUME' | 'NEW_POOL' | 'PRICE_OFF' | 'FEW_WALLETS' | 'GHOST' | 'OTHER_COIN' | 'ODD_PAIR'
  | 'HONEYPOT' | 'MINT_ON' | 'FREEZE_ON' | 'TOP10' | 'COPYCAT' | 'TRANSFER_FEE' | 'DELEGATE';

export interface Warning {
  code: WarningCode;
  severity: Severity;
  /** Short name, e.g. "Thin pool". */
  title: string;
  /** One plain-English line, always carrying the number behind it. */
  line: string;
}

export interface TokenRef { address: string; symbol: string; name: string }

export interface Pool {
  address: string;
  dexId: string;
  dexName: string;
  /** Pair as `BASE/QUOTE`, without fee suffix. */
  pair: string;
  /** Which side of the pool the checked coin is on. */
  side: 'base' | 'quote';
  /** The other coin in the pool. */
  counter: TokenRef;
  /** USD price of the checked coin in this pool. */
  priceUsd: number | null;
  /** Liquidity as shown on charts: both sides added up. */
  liquidityUsd: number | null;
  /** USD value of the checked coin held by the pool. */
  ownSideUsd: number | null;
  /** USD value of the other coin (usually SOL or USDC) held by the pool: what sellers can take out. */
  counterSideUsd: number | null;
  volume24hUsd: number | null;
  trades24h: number | null;
  wallets24h: number | null;
  createdAt: string | null;
  ageHours: number | null;
}

export interface ScoreParts {
  depth: number; volume: number; wallets: number; age: number; price: number; penalty: number; total: number;
}

export interface ScoredPool extends Pool { score: ScoreParts; warnings: Warning[] }

export interface TokenInfo extends TokenRef {
  coingeckoId: string | null;
  top10Pct: number | null;
  holders: number | null;
  mintAuthorityOn: boolean | null;
  freezeAuthorityOn: boolean | null;
  honeypot: boolean | null;
}

export interface ChainMint {
  mintAuthorityOn: boolean;
  freezeAuthorityOn: boolean;
  transferFeeBps: number;
  permanentDelegate: boolean;
}

export interface Candidate extends TokenRef {
  coingeckoId: string | null;
  rank: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
}

export interface CheckResult {
  token: TokenInfo;
  chain: ChainMint | null;
  tokenWarnings: Warning[];
  /** Listed coin that shares this ticker, if the checked coin is not listed itself. */
  listedTwin: Candidate | null;
  pools: ScoredPool[];
  best: ScoredPool;
  /** Pool whose price the others are compared with. */
  anchor: ScoredPool;
  /** True when more pools exist than were checked. */
  truncated: boolean;
  /** Launch-curve progress in percent, only for coins still on a curve. */
  curvePct: number | null;
  level: 'ok' | 'caution' | 'danger';
  /** Near-dead coins with the same name that were left out of the pick list. */
  hiddenTwins?: number;
  checkedAt: number;
}
