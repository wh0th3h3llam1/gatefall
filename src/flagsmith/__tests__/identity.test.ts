import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('../../../scripts/ts-hooks.mjs', import.meta.url);
const { getOrCreateIdentity, isPlayerIdentity, resetMemoryIdentity } = await import('../identity');
const { IDENTITY_STORAGE_KEY } = await import('../names');

class MemStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

beforeEach(() => resetMemoryIdentity());

test('creates gf_<uuid v4>, stores it, and reuses it', () => {
  const s = new MemStorage();
  const a = getOrCreateIdentity(() => s);
  assert.equal(a.persisted, true);
  assert.ok(isPlayerIdentity(a.id), a.id);
  assert.equal(s.getItem(IDENTITY_STORAGE_KEY), a.id);
  assert.deepEqual(getOrCreateIdentity(() => s), a);
});

test('replaces a malformed stored value', () => {
  const s = new MemStorage();
  s.setItem(IDENTITY_STORAGE_KEY, 'hello');
  const a = getOrCreateIdentity(() => s);
  assert.notEqual(a.id, 'hello');
  assert.ok(isPlayerIdentity(a.id));
});

test('storage that throws falls back to one stable in-memory id, persisted: false', () => {
  const throwing = () => {
    throw new DOMException('denied', 'SecurityError');
  };
  const a = getOrCreateIdentity(throwing);
  const b = getOrCreateIdentity(throwing);
  assert.equal(a.persisted, false);
  assert.ok(isPlayerIdentity(a.id));
  assert.equal(b.id, a.id);
});

test('setItem that silently drops the value counts as not persisted', () => {
  const dropping = { getItem: () => null, setItem: () => {} };
  assert.equal(getOrCreateIdentity(() => dropping).persisted, false);
});

test('no storage at all (SSR / Node) gives an in-memory id', () => {
  assert.equal(getOrCreateIdentity(() => null).persisted, false);
});
