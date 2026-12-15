// Records the live API answers behind one check, trimmed to the fields Poolwise reads.
// Usage: node scripts/record-fixture.ts <mint> <name>
import { writeFileSync } from 'node:fs';
import { CoinGecko, heliusReader, lookup, type ChainMint } from '@poolwise/core';

const [input, name] = process.argv.slice(2);
if (!input || !name) throw new Error('usage: record-fixture.ts <mint or ticker> <name>');

const DROP = new Set(['description', 'price_change_percentage', 'image', 'image_url', 'banner_image_url', 'websites', 'categories', 'gt_category_ids',
  'm5', 'm15', 'm30', 'h1', 'h6', 'thumb', 'large', 'detail_platforms', 'links', 'public_notice', 'additional_notices', 'block_time_in_minutes',
  'nfts', 'exchanges', 'icos']);
const prune = (v: any): any => Array.isArray(v) ? v.map(prune)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !DROP.has(k)).map(([k, x]) => [k, prune(x)])) : v;

const http: Record<string, unknown> = {};
const record: typeof fetch = async (url, init) => {
  const r = await fetch(url, init);
  const path = String(url).replace('https://pro-api.coingecko.com/api/v3', '');
  http[path] = r.ok ? prune(await r.clone().json()) : { __status: r.status };
  return r;
};
const chain: Record<string, ChainMint | null> = {};
const reader = heliusReader(process.env.HELIUS_API_KEY);
const now = Date.now();
await lookup({
  cg: new CoinGecko({ apiKey: process.env.COINGECKO_API_KEY ?? '', fetch: record }),
  chain: reader && { read: async (m) => (chain[m] = await reader.read(m)) },
  now: () => now,
}, input);
writeFileSync(new URL(`../packages/core/test/fixtures/${name}.json`, import.meta.url), JSON.stringify({ input, now, chain, http }));
console.log(name, Object.keys(http).length, 'responses');
