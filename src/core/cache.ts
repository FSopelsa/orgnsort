import type { StoragePort } from './model';

export class Cache {
  constructor(private storage: StoragePort, private now = Date.now) {}
  read<T>(key: string, validate: (value: unknown) => value is T): { value: T; stale: boolean; at: number } | undefined {
    try {
      const entry = JSON.parse(this.storage.get(`cache:${key}`) || 'null');
      if (entry?.version !== 1 || !Number.isFinite(entry.at) || !Number.isFinite(entry.expires) || !validate(entry.value)) return;
      return { value: entry.value, stale: this.now() > entry.expires, at: entry.at };
    } catch { return; }
  }
  write<T>(key: string, value: T, ttl: number): void {
    // Cache quota/disabled storage must never turn a successful fetch into failure.
    try { this.storage.set(`cache:${key}`, JSON.stringify({ version: 1, at: this.now(), expires: this.now() + ttl, value })); } catch { /* Memory result remains usable. */ }
  }
}
