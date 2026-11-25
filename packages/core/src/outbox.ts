// Offline outbox: masked payloads wait here until the network is back.
// Only OutboxItem (masked payload + counts + hash) is stored; the token vault stays in memory.
import type { OutboxItem, CloudResult } from './pipeline';
import { leakCheck } from './leakCheck';

export interface OutboxStore {
  getAll(): Promise<OutboxItem[]>;
  put(item: OutboxItem): Promise<void>;
  delete(id: string): Promise<void>;
}

export class MemoryOutboxStore implements OutboxStore {
  private items = new Map<string, OutboxItem>();
  async getAll() {
    return [...this.items.values()].sort((a, b) => a.createdAt - b.createdAt);
  }
  async put(item: OutboxItem) {
    this.items.set(item.id, item);
  }
  async delete(id: string) {
    this.items.delete(id);
  }
}

const DB = 'airlock';
const STORE = 'outbox';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export class IdbOutboxStore implements OutboxStore {
  async getAll() {
    const all = await tx<OutboxItem[]>('readonly', (s) => s.getAll() as IDBRequest<OutboxItem[]>);
    return all.sort((a, b) => a.createdAt - b.createdAt);
  }
  async put(item: OutboxItem) {
    await tx('readwrite', (s) => s.put(item));
  }
  async delete(id: string) {
    await tx('readwrite', (s) => s.delete(id));
  }
}

export interface FlushResult {
  item: OutboxItem;
  result?: CloudResult;
  error?: string;
}

/**
 * Sends every queued item. Each payload is leak-checked again (pattern check) before sending;
 * a failing item is kept and reported, never sent.
 */
export async function flushOutbox(
  store: OutboxStore,
  send: (payload: string, opts: { grounding: boolean }) => Promise<CloudResult>,
  opts: { customTerms?: string[] } = {}
): Promise<FlushResult[]> {
  const out: FlushResult[] = [];
  for (const item of await store.getAll()) {
    const check = leakCheck(item.payload, undefined, { customTerms: opts.customTerms });
    if (!check.ok) {
      out.push({ item, error: 'leak-check-failed' });
      continue;
    }
    try {
      const result = await send(item.payload, { grounding: item.grounding });
      await store.delete(item.id);
      out.push({ item, result });
    } catch (err) {
      out.push({ item, error: err instanceof Error ? err.message : String(err) });
      break; // probably still offline; keep the rest queued
    }
  }
  return out;
}
