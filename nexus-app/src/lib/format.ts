export function statusLabel(state: string): string {
  switch (state) {
    case 'accepted':
      return 'Queued';
    case 'pending':
      return 'Pending';
    case 'running':
      return 'Running';
    case 'pending_approval':
      return 'Approval';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'timed_out':
      return 'Timed out';
    default:
      return 'Unknown';
  }
}

export function isTerminal(state: string): boolean {
  return state === 'completed' || state === 'failed' || state === 'cancelled' || state === 'timed_out';
}

export function formatDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelative(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return 'just now';
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return formatDate(value);
}

export function formatDuration(ms?: number): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${rest}s`;
}

export function formatUptime(startedAt?: string): string {
  if (!startedAt) return '—';
  const started = new Date(startedAt).getTime();
  if (!Number.isFinite(started)) return '—';
  return formatDuration(Date.now() - started);
}

export function initials(value: string): string {
  const parts = value.split(/[:\s._-]+/).filter(Boolean);
  const tail = parts.slice(-2).map((part) => part[0]?.toUpperCase() ?? '');
  return tail.join('') || 'NX';
}

export function shortId(value: string, length = 8): string {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

// The runtime's outcome summary is operator telemetry:
// "state=... | objective=... | ... | result=<agent answer>". Owners want the
// answer, so the UI drops the telemetry prefix when the runtime names one.
export function reportText(summary?: string): string {
  if (!summary) return '';
  const marker = ' | result=';
  const at = summary.lastIndexOf(marker);
  const text = at >= 0 ? summary.slice(at + marker.length) : summary;
  return text.trim();
}
