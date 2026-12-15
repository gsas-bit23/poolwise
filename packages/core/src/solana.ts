import { TtlCache } from './cache.ts';
import type { ChainMint } from './types.ts';

/** Reads a mint account straight from Solana. */
export interface MintReader { read(mint: string): Promise<ChainMint | null> }

export function parseMint(result: any): ChainMint | null {
  const parsed = result?.value?.data?.parsed;
  if (parsed?.type !== 'mint') return null;
  const info = parsed.info;
  const ext = (name: string) => (info.extensions ?? []).find((e: any) => e.extension === name)?.state;
  return {
    mintAuthorityOn: info.mintAuthority != null,
    freezeAuthorityOn: info.freezeAuthority != null,
    transferFeeBps: Number(ext('transferFeeConfig')?.newerTransferFee?.transferFeeBasisPoints ?? 0),
    permanentDelegate: ext('permanentDelegate')?.delegate != null,
  };
}

export class RpcMintReader implements MintReader {
  readonly #url: string;
  readonly #fetch: typeof fetch;
  readonly #cache = new TtlCache(2_000);

  constructor(url: string, f: typeof fetch = fetch) { this.#url = url; this.#fetch = f; }

  /** Null means "could not read"; callers must not treat it as "safe". */
  async read(mint: string): Promise<ChainMint | null> {
    try {
      return await this.#cache.get(mint, 300_000, async () => {
        const r = await this.#fetch(this.#url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [mint, { encoding: 'jsonParsed' }] }),
          signal: AbortSignal.timeout(5_000),
        });
        if (!r.ok) throw new Error(`rpc ${r.status}`);
        const j: any = await r.json();
        if (j.error) throw new Error('rpc error');
        return parseMint(j.result);
      });
    } catch { return null; }
  }
}

export function heliusReader(apiKey: string | undefined): MintReader | null {
  return apiKey ? new RpcMintReader(`https://mainnet.helius-rpc.com/?api-key=${apiKey}`) : null;
}
