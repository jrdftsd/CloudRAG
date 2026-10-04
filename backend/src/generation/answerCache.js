export class AnswerCache {
  constructor({ capacity = 32, ttlMs = 300000, now = Date.now } = {}) { this.capacity = capacity; this.ttlMs = ttlMs; this.now = now; this.entries = new Map(); }
  get(key) {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (this.now() - entry.created >= this.ttlMs) { this.entries.delete(key); return null; }
    this.entries.delete(key); this.entries.set(key, entry);
    return structuredClone(entry.value);
  }
  set(key, value) {
    if (value.status !== 'answered') return;
    this.entries.delete(key); this.entries.set(key, { created: this.now(), value: structuredClone(value) });
    while (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value);
  }
}
