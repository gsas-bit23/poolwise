const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** True when `s` is base58 text that decodes to exactly 32 bytes, i.e. a Solana address. */
export function isSolanaAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(ALPHABET.indexOf(c));
  const zeros = s.length - s.replace(/^1+/, '').length;
  const body = n === 0n ? 0 : Math.ceil(n.toString(16).length / 2);
  return zeros + body === 32;
}
