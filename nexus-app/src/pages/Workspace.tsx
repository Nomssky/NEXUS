import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApprovals, useHealth, useRecoveryExecutions, useStatus, useSubmitIntelligence, queryKeys } from '../api/hooks';
import { ApprovalCard } from '../components/ApprovalCard';
import { Icon, type IconName } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { buildObjective, MODES, type ModeValues, type WorkspaceMode } from '../lib/modes';
import { loadRuns, rememberRun, type RunRecord } from '../lib/runs';
import {
  errorMessage,
  formatRelative,
  formatUptime,
  isTerminal,
  shortId,
} from '../lib/format';
import { RunDetail } from './RunDetail';

const MODE_ORDER: WorkspaceMode[] = [
  'command',
  'research',
  'development',
  'media',
  'meeting',
];

const MODE_ICONS: Record<WorkspaceMode, IconName> = {
  command: 'command',
  research: 'research',
  development: 'code',
  media: 'media',
  meeting: 'meeting',
};

const BLANK: ModeValues = { objective: '' };
const ROW_LIMIT = 40;

type RunFilter = 'all' | 'active' | 'approval' | 'finished';

interface WorkspaceProps {
  businessId: string;
  actorId: string;
  onOpenInbox: () => void;
}

export const Workspace: React.FC<WorkspaceProps> = ({ businessId, actorId, onOpenInbox }) => {
  const [mode, setMode] = useState<WorkspaceMode>('command');
  const [values, setValues] = useState<ModeValues>(BLANK);
  const [filter, setFilter] = useState<RunFilter>('all');
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<RunRecord[]>(loadRuns);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const executions = useRecoveryExecutions(businessId);
  const approvals = useApprovals(businessId);
  const health = useHealth();
  const status = useStatus();
  const submit = useSubmitIntelligence();

  const spec = MODES[mode];
  const recordsById = useMemo(
    () => new Map(records.map((record) => [record.id, record])),
    [records]
  );

  const rows = useMemo(() => {
    const list = [...(executions.data?.executions ?? [])].sort((a, b) => {
      const at = new Date(a.updated_at).getTime();
      const bt = new Date(b.updated_at).getTime();
      return bt - at || (a.execution_id < b.execution_id ? 1 : -1);
    });
    const matches = (state: string) => {
      if (filter === 'active') return state === 'running' || state === 'accepted' || state === 'pending';
      if (filter === 'approval') return state === 'pending_approval';
      if (filter === 'finished') return isTerminal(state);
      return true;
    };
    return list.filter((execution) => matches(execution.state)).slice(0, ROW_LIMIT);
  }, [executions.data, filter]);

  const pendingApprovals = (approvals.data?.approvals ?? []).filter(
    (approval) => approval.status === 'PENDING'
  );

  const counts = useMemo(() => {
    const list = executions.data?.executions ?? [];
    return {
      all: list.length,
      active: list.filter((item) => ['running', 'accepted', 'pending'].includes(item.state)).length,
      approval: list.filter((item) => item.state === 'pending_approval').length,
      finished: list.filter((item) => isTerminal(item.state)).length,
    };
  }, [executions.data]);

  const selected = selectedId ? recordsById.get(selectedId) : undefined;

  const submitObjective = (event: React.FormEvent) => {
    event.preventDefault();
    const objective = buildObjective(mode, values).trim();
    if (objective.length < 3) {
      setError('Describe the objective in at least 3 characters.');
      return;
    }
    if (objective.length > 4000) {
      setError('Objective is too long. Keep it under 4,000 characters.');
      return;
    }
    setError(null);
    submit.mutate(
      {
        business_id: businessId,
        actor_id: actorId,
        objective: { description: objective },
      },
      {
        onSuccess: (response) => {
          const record: RunRecord = {
            id: response.execution_id,
            objective,
            mode,
            createdAt: new Date().toISOString(),
          };
          rememberRun(record);
          setRecords((current) => [record, ...current.filter((item) => item.id !== record.id)].slice(0, ROW_LIMIT));
          setValues(BLANK);
          setSelectedId(record.id);
          void queryClient.invalidateQueries({ queryKey: queryKeys.recoveryExecutions(businessId) });
        },
        onError: (cause) => setError(errorMessage(cause)),
      }
    );
  };

  const onComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submitObjective(event);
    }
  };

  if (selectedId) {
    return (
      <RunDetail
        businessId={businessId}
        executionId={selectedId}
        record={selected}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>What should NEXUS get done?</h1>
          <p className="lede">
            Give it one objective. It plans, uses governed tools, and stops for your
            decision when authority runs out.
          </p>
        </div>
        <div className="page-meta">
          <span className="pill">
            <Icon name="cpu" size={13} />
            {counts.active > 0 ? `${counts.active} active` : 'Idle'}
          </span>
        </div>
      </header>

      <form className="card composer" onSubmit={submitObjective}>
        <div className="seg" role="group" aria-label="Workspace mode">
          {MODE_ORDER.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => {
                setMode(item);
                setError(null);
              }}
            >
              <Icon name={MODE_ICONS[item]} size={15} />
              {MODES[item].title}
            </button>
          ))}
        </div>

        <p className="field-hint" style={{ marginTop: 14 }}>
          {spec.description}
        </p>

        <label className="sr-only" htmlFor="objective">
          Objective
        </label>
        <textarea
          id="objective"
          className="composer-input"
          style={{ marginTop: 10 }}
          value={values.objective}
          onChange={(event) => {
            setValues({ ...values, objective: event.target.value });
            if (error) setError(null);
          }}
          onKeyDown={onComposerKeyDown}
          placeholder={spec.placeholder}
          maxLength={4000}
          autoFocus
        />

        {spec.fields.length > 0 && (
          <div className="composer-extras">
            {spec.fields.map((field) => (
              <div className="field" key={field.name}>
                <label className="field-label" htmlFor={`field-${field.name}`}>
                  {field.label}
                </label>
                {field.kind === 'select' ? (
                  <select
                    id={`field-${field.name}`}
                    className="select"
                    value={values[field.name] ?? ''}
                    onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                  >
                    <option value="">Choose…</option>
                    {field.options?.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`field-${field.name}`}
                    className="input"
                    value={values[field.name] ?? ''}
                    onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                    placeholder={field.placeholder}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="alert" role="alert">
            <Icon name="alert" size={15} />
            <span>{error}</span>
          </div>
        )}

        <div className="composer-bar">
          <span className="composer-hint">
            <span className="kbd">Enter</span> to run · <span className="kbd">Shift</span>+
            <span className="kbd">Enter</span> for a new line
          </span>
          <button className="btn btn-primary" type="submit" disabled={submit.isPending}>
            {submit.isPending && <span className="spinner" aria-hidden="true" />}
            {submit.isPending ? 'Starting…' : spec.submitLabel}
          </button>
        </div>
      </form>

      <div className="workspace-grid">
        <section className="panel" aria-labelledby="runs-title">
          <div className="panel-head">
            <h2 id="runs-title">Runs</h2>
            <button className="link" type="button" onClick={() => executions.refetch()} disabled={executions.isFetching}>
              {executions.isFetching ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>

          <div className="seg" style={{ margin: '0 16px 8px' }}>
            {(
              [
                ['all', 'All', counts.all],
                ['active', 'Active', counts.active],
                ['approval', 'Needs you', counts.approval],
                ['finished', 'Finished', counts.finished],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
                <span style={{ color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>{count}</span>
              </button>
            ))}
          </div>

          <div className="runs">
            {executions.isLoading &&
              [0, 1, 2].map((row) => (
                <div className="run" key={row}>
                  <span className="skeleton" style={{ width: 8, height: 8, borderRadius: 99 }} />
                  <span className="run-main">
                    <span className="skeleton" style={{ width: `${58 - row * 8}%` }} />
                    <span className="skeleton" style={{ width: '34%', marginTop: 5, opacity: 0.6 }} />
                  </span>
                </div>
              ))}

            {!executions.isLoading && rows.length === 0 && (
              <div className="empty">
                <Icon name="command" size={22} />
                <strong>{filter === 'all' ? spec.emptyTitle : 'Nothing in this view'}</strong>
                <p>{filter === 'all' ? spec.emptyBody : 'Switch the filter or start a new objective above.'}</p>
              </div>
            )}

            {rows.map((execution) => {
              const record = recordsById.get(execution.execution_id);
              return (
                <button
                  className="run"
                  type="button"
                  key={execution.execution_id}
                  onClick={() => setSelectedId(execution.execution_id)}
                >
                  <span className="dot" data-state={execution.state} aria-hidden="true" />
                  <span className="run-main">
                    <span className="run-title">
                      {record?.objective ?? `Execution ${shortId(execution.execution_id)}`}
                    </span>
                    <span className="run-sub">
                      <span>{record ? MODES[record.mode].title : execution.division_id ?? 'General'}</span>
                      <span className="sep">·</span>
                      <span>{formatRelative(execution.updated_at)}</span>
                    </span>
                  </span>
                  <StatusBadge state={execution.state} />
                  <Icon name="chevron-right" size={15} className="icon-chevron" />
                </button>
              );
            })}
          </div>
        </section>

        <div className="stack">
          <section className="panel" aria-labelledby="needs-title">
            <div className="panel-head">
              <h2 id="needs-title">Needs you</h2>
              <button className="link" type="button" onClick={onOpenInbox}>
                Open inbox
              </button>
            </div>
            {pendingApprovals.length === 0 ? (
              <div className="empty">
                <Icon name="shield" size={20} />
                <strong>No decisions waiting</strong>
                <p>NEXUS is running inside its delegated authority.</p>
              </div>
            ) : (
              <div className="approvals">
                {pendingApprovals.slice(0, 2).map((approval) => (
                  <ApprovalCard key={approval.entity_id} approval={approval} businessId={businessId} />
                ))}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="runtime-title">
            <div className="panel-head">
              <h2 id="runtime-title">Runtime</h2>
              <span className="badge" data-state={health.isSuccess ? 'completed' : undefined}>
                {health.isSuccess ? 'Up' : health.isLoading ? 'Checking' : 'Unreachable'}
              </span>
            </div>
            <dl className="kv" style={{ padding: '0 18px 18px' }}>
              <dt>Business</dt>
              <dd className="mono">{businessId}</dd>
              <dt>Health</dt>
              <dd>{health.data?.status ?? '—'}</dd>
              <dt>Engine</dt>
              <dd className="mono">{status.data?.status ?? '—'}</dd>
              <dt>Uptime</dt>
              <dd>{formatUptime(health.data?.started_at)}</dd>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
