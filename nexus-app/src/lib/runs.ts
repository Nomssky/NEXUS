import { MODES, type WorkspaceMode } from './modes';

export interface RunRecord {
  id: string;
  objective: string;
  mode: WorkspaceMode;
  agentId?: string;
  createdAt: string;
}

const RUNS_KEY = 'nexus.operator.runs.v1';
const LIMIT = 40;

/**
 * The backend exposes authoritative execution state but no bounded list of
 * objective text. Keep the label locally, then reconcile it with the durable
 * list by execution id. This store never holds credentials.
 */
export function loadRuns(): RunRecord[] {
  try {
    const raw = localStorage.getItem(RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RunRecord =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as RunRecord).id === 'string' &&
        typeof (item as RunRecord).objective === 'string' &&
        typeof (item as RunRecord).createdAt === 'string' &&
        typeof (item as RunRecord).mode === 'string' &&
        (item as RunRecord).mode in MODES
    );
  } catch {
    return [];
  }
}

export function rememberRun(record: RunRecord): void {
  const next = [record, ...loadRuns().filter((item) => item.id !== record.id)].slice(0, LIMIT);
  localStorage.setItem(RUNS_KEY, JSON.stringify(next));
}
