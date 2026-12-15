/** Sliding-window limit per user: a Telegram id for the bot, a network address for the website. */
export class UserLimiter<K = number> {
  #hits = new Map<K, number[]>();
  readonly #max: number;
  readonly #windowMs: number;
  readonly #now: () => number;

  constructor(max = 8, windowMs = 60_000, now: () => number = Date.now) { this.#max = max; this.#windowMs = windowMs; this.#now = now; }

  /** 0 when allowed, otherwise the seconds to wait. */
  take(user: K): number {
    const now = this.#now();
    if (this.#hits.size > 10_000) for (const [u, t] of this.#hits) if ((t.at(-1) ?? 0) <= now - this.#windowMs) this.#hits.delete(u);
    const recent = (this.#hits.get(user) ?? []).filter((t) => t > now - this.#windowMs);
    if (recent.length >= this.#max) {
      this.#hits.set(user, recent);
      return Math.max(1, Math.ceil((recent[0]! + this.#windowMs - now) / 1000));
    }
    recent.push(now);
    this.#hits.set(user, recent);
    return 0;
  }
}
