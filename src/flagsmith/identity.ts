// Player identity: gf_<uuid v4>, kept in localStorage 'gf.identity'. Contract §6.
import { IDENTITY_PREFIX, IDENTITY_STORAGE_KEY } from './names';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface PlayerIdentity {
  id: string;
  /** false when storage is unavailable: the id would change on reload, so the client never exposes it. */
  persisted: boolean;
}

const ID_RE = new RegExp(`^${IDENTITY_PREFIX}[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`);

export function isPlayerIdentity(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

export function newIdentity(randomUUID: () => string = () => crypto.randomUUID()): string {
  return IDENTITY_PREFIX + randomUUID().toLowerCase();
}

let memoryId: string | null = null;

/** Test hook: forget the in-memory fallback id. */
export function resetMemoryIdentity(): void {
  memoryId = null;
}

function defaultStorage(): StorageLike | null {
  // Reading `localStorage` itself can throw (SecurityError with blocked site data).
  return typeof localStorage === 'undefined' ? null : localStorage;
}

/**
 * Returns the stored identity, or creates and stores one. If storage is missing or throws, returns
 * a per-page in-memory id with `persisted: false`.
 */
export function getOrCreateIdentity(
  getStorage: () => StorageLike | null = defaultStorage,
  randomUUID?: () => string,
): PlayerIdentity {
  try {
    const storage = getStorage();
    if (!storage) throw new Error('no storage');
    const stored = storage.getItem(IDENTITY_STORAGE_KEY);
    if (isPlayerIdentity(stored)) return { id: stored, persisted: true };
    const id = newIdentity(randomUUID);
    storage.setItem(IDENTITY_STORAGE_KEY, id);
    // Some browsers accept setItem but drop it (quota 0); only trust what reads back.
    if (storage.getItem(IDENTITY_STORAGE_KEY) !== id) throw new Error('storage did not persist');
    return { id, persisted: true };
  } catch {
    memoryId ??= newIdentity(randomUUID);
    return { id: memoryId, persisted: false };
  }
}
