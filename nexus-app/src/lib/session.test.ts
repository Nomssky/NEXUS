import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearIdentity, loadIdentity, saveIdentity } from './session';

const store = new Map<string, string>();

vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  clear: () => store.clear(),
});

describe('operator identity', () => {
  beforeEach(() => {
    store.clear();
  });

  afterEach(() => {
    store.clear();
  });

  it('round-trips non-secret identity', () => {
    saveIdentity({ actorId: 'nx:human:bootstrap', businessId: 'default' });
    expect(loadIdentity()).toEqual({ actorId: 'nx:human:bootstrap', businessId: 'default' });
  });

  it('never persists a credential field', () => {
    saveIdentity({ actorId: 'a', businessId: 'b', credential: 'secret' } as never);
    expect(localStorage.getItem('nexus.operator.identity.v1')).toBe(
      JSON.stringify({ actorId: 'a', businessId: 'b' })
    );
  });

  it('rejects incomplete records', () => {
    localStorage.setItem(
      'nexus.operator.identity.v1',
      JSON.stringify({ actorId: 'nx:human:bootstrap', businessId: '' })
    );
    expect(loadIdentity()).toBeNull();
  });

  it('survives corrupt JSON and clears cleanly', () => {
    localStorage.setItem('nexus.operator.identity.v1', '{not json');
    expect(loadIdentity()).toBeNull();
    saveIdentity({ actorId: 'a', businessId: 'b' });
    clearIdentity();
    expect(loadIdentity()).toBeNull();
  });
});
