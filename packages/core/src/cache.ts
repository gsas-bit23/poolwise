interface Entry { expires: number; value: Promise<unknown> }

/** Small TTL cache. Concurrent callers of the same key share one request; failures are not kept. */
export class TtlCache {
  #map = new Map<string, Entry>();
  readonly #max: number;
  readonly #now: () => number;

  constructor(max = 2_000, now: () => number = Date.now) { this.#max = max; this.#now = now; }

  get<V>(key: string, ttlMs: number, load: () => Promise<V>): Promise<V> {
    const hit = this.#map.get(key);
    if (hit && hit.expires > this.#now()) return hit.value as Promise<V>;
    const value = load();
    this.#map.delete(key);
    this.#map.set(key, { expires: this.#now() + ttlMs, value });
    value.catch(() => { if (this.#map.get(key)?.value === value) this.#map.delete(key); });
    while (this.#map.size > this.#max) this.#map.delete(this.#map.keys().next().value!);
    return value;
  }
}
