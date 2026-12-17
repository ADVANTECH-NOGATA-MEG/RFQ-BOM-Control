export class LruCache {
  static #instances = new Set();

  // Drop every cache at once (e.g. after the database is restored from a backup).
  static clearAll() {
    for (const cache of LruCache.#instances) cache.clear();
  }

  #max;
  #map;

  constructor(max = 10) {
    this.#max = max;
    this.#map = new Map();
    LruCache.#instances.add(this);
  }

  get(key) {
    if (!this.#map.has(key)) return undefined;
    const value = this.#map.get(key);
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }

  set(key, value) {
    if (this.#map.has(key)) this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.#max) {
      this.#map.delete(this.#map.keys().next().value);
    }
  }

  invalidate(key) {
    this.#map.delete(key);
  }

  clear() {
    this.#map.clear();
  }
}
