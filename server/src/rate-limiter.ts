/** Conta acontecimentos por chave em janelas fixas. */
export class RateLimiter {
  private counts = new Map<string, number>();
  private windowStart = Date.now();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  private roll(): void {
    if (Date.now() - this.windowStart < this.windowMs) return;
    this.counts = new Map();
    this.windowStart = Date.now();
  }

  isExceeded(key: string): boolean {
    this.roll();
    return (this.counts.get(key) ?? 0) >= this.limit;
  }

  record(key: string): void {
    this.roll();
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
  }
}
