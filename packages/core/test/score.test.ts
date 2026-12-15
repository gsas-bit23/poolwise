import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickAnchor, rankPools, usableDepth, USDC_MINT } from '../src/index.ts';
import { pool } from './helpers.ts';

const usdc = { address: USDC_MINT, symbol: 'USDC', name: 'USD Coin' };

test('usable depth is twice the smaller side, capped at what is shown', () => {
  assert.equal(usableDepth(pool({ liquidityUsd: 1_700_000, ownSideUsd: 1_699_995, counterSideUsd: 5 })), 10);
  assert.equal(usableDepth(pool({ liquidityUsd: 100, ownSideUsd: 60, counterSideUsd: 60 })), 100);
  assert.equal(usableDepth(pool({ liquidityUsd: 100, ownSideUsd: null, counterSideUsd: null })), 100);
  assert.equal(usableDepth(pool({ liquidityUsd: null })), 0);
});

test('the deeper of two healthy pools wins', () => {
  const big = pool({ liquidityUsd: 900_000 });
  const { ranked } = rankPools([pool({ liquidityUsd: 90_000 }), big]);
  assert.equal(ranked[0]!.address, big.address);
});

test('a huge hollow pool loses to a small real one', () => {
  const real = pool({ liquidityUsd: 60_000, volume24hUsd: 30_000 });
  const fake = pool({ liquidityUsd: 5_000_000, ownSideUsd: 4_999_994, counterSideUsd: 6, wallets24h: 2, trades24h: 6, volume24hUsd: 1 });
  const { ranked } = rankPools([fake, real]);
  assert.equal(ranked[0]!.address, real.address);
  assert.equal(ranked[1]!.warnings[0]!.severity, 'danger');
});

test('a mispriced deep pool is not used as the reference when three active pools disagree', () => {
  const bad = pool({ liquidityUsd: 2_000_000, priceUsd: 4 });
  const pools = [bad, pool({ liquidityUsd: 300_000 }), pool({ liquidityUsd: 200_000 }), pool({ liquidityUsd: 100_000 })];
  assert.notEqual(pickAnchor(pools).address, bad.address);
  assert.notEqual(rankPools(pools).ranked[0]!.address, bad.address);
});

test('fake volume and unusual pairs cost points', () => {
  const total = (over: Parameters<typeof pool>[0]) => {
    const p = pool(over);
    return rankPools([p, pool({ counter: usdc })]).ranked.find((r) => r.address === p.address)!.score.total;
  };
  const clean = total({});
  assert.ok(total({ trades24h: 60_000, wallets24h: 300 }) <= clean - 15);
  assert.equal(total({ counter: { address: 'X', symbol: 'X', name: 'X' } }), clean - 20);
});

test('score stays between 0 and 100, and a lone pool earns no price points', () => {
  const top = rankPools([pool({ liquidityUsd: 5e7, volume24hUsd: 5e7, wallets24h: 9_000, trades24h: 20_000 }), pool()]).ranked[0]!;
  assert.equal(top.score.total, 100);
  assert.equal(rankPools([pool({ liquidityUsd: 10, volume24hUsd: 0, wallets24h: 0, trades24h: 0, ageHours: 0 })]).ranked[0]!.score.total, 0);
  assert.equal(rankPools([pool()]).ranked[0]!.score.price, 0);
});
