import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COIN_WARNINGS, POOL_WARNINGS } from '../../web/src/content/warnings.ts';

test('the guide explains every warning the bot can print, under the same name', () => {
  const src = readFileSync(new URL('../../../packages/core/src/warnings.ts', import.meta.url), 'utf8');
  const printed = new Set([...src.matchAll(/title: ([^\n]*?), line|title: ([^\n]*?),\n/g)]
    .flatMap((m) => [...(m[1] ?? m[2])!.matchAll(/'([^']+)'|"([^"]+)"/g)].map((t) => t[1] ?? t[2]!)));
  assert.ok(printed.size >= 17, `${printed.size} titles found`);
  assert.deepEqual(new Set([...POOL_WARNINGS, ...COIN_WARNINGS].map((w) => w.name)), printed);
});
