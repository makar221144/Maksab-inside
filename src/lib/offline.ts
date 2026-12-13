import type { SyncOp } from './types';

/**
 * Offline-first persistence.
 * - Sync queue lives in IndexedDB (`maksab-internal` / `sync-queue`).
 * - A localStorage mirror of the queue is kept as fallback (private-mode etc.).
 * - Cached records live in localStorage so the app boots instantly offline.
 */

const DB_NAME = 'maksab-internal';
const STORE = 'sync-queue';
const QUEUE_LS_KEY = 'maksab.internal.queue.v1';
export const CACHE_KEY = 'maksab.internal.cache.v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'opId' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

function readLsQueue(): SyncOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_LS_KEY);
    return raw ? (JSON.parse(raw) as SyncOp[]) : [];
  } catch {
    return [];
  }
}

function writeLsQueue(q: SyncOp[]) {
  try {
    localStorage.setItem(QUEUE_LS_KEY, JSON.stringify(q));
  } catch {
    /* storage full/blocked — IndexedDB copy is authoritative */
  }
}

export async function loadQueue(): Promise<SyncOp[]> {
  try {
    const fromIdb = await tx<SyncOp[]>('readonly', (s) => s.getAll() as IDBRequest<SyncOp[]>);
    if (fromIdb && fromIdb.length) {
      fromIdb.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
      return fromIdb;
    }
    return readLsQueue();
  } catch {
    return readLsQueue();
  }
}

export async function saveQueue(queue: SyncOp[]): Promise<void> {
  writeLsQueue(queue);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      const store = t.objectStore(STORE);
      store.clear();
      queue.forEach((op) => store.put(op));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  } catch {
    /* localStorage mirror already saved */
  }
}

export async function enqueue(op: SyncOp): Promise<SyncOp[]> {
  const q = await loadQueue();
  // Coalesce repeated upserts of the same row: keep only the latest payload.
  const key = `${op.table}:${op.kind}:${String(op.payload.id ?? '')}`;
  const filtered = q.filter(
    (x) => `${x.table}:${x.kind}:${String(x.payload.id ?? '')}` !== key || !op.payload.id,
  );
  const next = [...filtered, op].sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  await saveQueue(next);
  return next;
}

export function loadCache<T>(): T | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveCache(data: unknown) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* quota exceeded — app still works in-memory */
  }
}
