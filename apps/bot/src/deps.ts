import { CoinGecko, heliusReader, type Deps } from '@poolwise/core';

export function depsFromEnv(env: NodeJS.ProcessEnv = process.env): Deps {
  if (!env.COINGECKO_API_KEY) {
    console.error('COINGECKO_API_KEY is not set. Add it to .env (see .env.example).');
    process.exit(1);
  }
  return { cg: new CoinGecko({ apiKey: env.COINGECKO_API_KEY }), chain: heliusReader(env.HELIUS_API_KEY) };
}
