import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRuns, rememberRun, type RunRecord } from './runs';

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

function record(id: string, objective = 'Do the thing'): RunRecord {
  return { id, objective, mode: 'command', createdAt: '2026-12-06T00:00:00Z' };
}

describe('local run labels', () => {
  beforeEach(() => store.clear());

  it('drops records with an unknown workspace mode', () => {
    localStorage.setItem(
      'nexus.operator.runs.v1',
      JSON.stringify([{ ...record('a'), mode: 'legacy-mode' }, record('b')])
    );
    expect(loadRuns().map((item) => item.id)).toEqual(['b']);
  });

  it('replaces a repeated execution instead of listing it twice', () => {
    rememberRun(record('a', 'First text'));
    rememberRun(record('a', 'Second text'));
    expect(loadRuns()).toHaveLength(1);
    expect(loadRuns()[0].objective).toBe('Second text');
  });

  it('keeps the newest 40 labels', () => {
    for (let index = 0; index < 45; index++) rememberRun(record(String(index)));
    const runs = loadRuns();
    expect(runs).toHaveLength(40);
    expect(runs[0].id).toBe('44');
  });
});
