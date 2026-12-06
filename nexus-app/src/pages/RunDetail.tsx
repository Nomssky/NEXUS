import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  queryKeys,
  useCancelIntelligence,
  useIntelligence,
  useIntelligenceTrace,
  useRecoveryExecution,
} from '../api/hooks';
import { Icon } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { MODES } from '../lib/modes';
import type { RunRecord } from '../lib/runs';
import {
  formatDate,
  formatDuration,
  isTerminal,
  shortId,
  statusLabel,
} from '../lib/format';
import {
  parseDurableResearchEvidence,
  parseDurableResearchSynthesis,
  parseResearchResult,
  parseResearchSynthesis,
} from '../types/research';
import { parseResearchEvaluation } from '../types/researchEvaluation';
import { isSafeExternalUrl } from '../types/api';

interface RunDetailProps {
  businessId: string;
  executionId: string;
  record?: RunRecord;
  onBack: () => void;
}

type DisplaySynthesis =
  | NonNullable<ReturnType<typeof parseDurableResearchSynthesis>['synthesis']>
  | NonNullable<ReturnType<typeof parseResearchSynthesis>['synthesis']>;

export const RunDetail: React.FC<RunDetailProps> = ({
  businessId,
  executionId,
  record,
  onBack,
}) => {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const queryClient = useQueryClient();

  const durable = useRecoveryExecution(executionId, businessId);
  const live = useIntelligence(executionId, businessId, { retry: false });
  const trace = useIntelligenceTrace(executionId, businessId, undefined, { retry: false });

  const cancel = useCancelIntelligence({
    onSuccess: () => {
      setConfirmCancel(false);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.recoveryExecutions(businessId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.recoveryExecution(executionId, businessId),
      });
    },
  });

  // A terminal live read can land just before the durable journal write. Pull
  // the journal once so the real completion time replaces "—" without waiting
  // for the next poll.
  const durableState = durable.data?.state;
  const refetchDurable = durable.refetch;
  useEffect(() => {
    if (!live.data || !isTerminal(live.data.status)) return;
    if (!durableState || isTerminal(durableState)) return;
    void refetchDurable();
  }, [live.data, durableState, refetchDurable]);

  const evidence = parseDurableResearchEvidence(durable.data?.research_evidence);
  const synthesis: DisplaySynthesis | undefined =
    parseDurableResearchSynthesis(durable.data?.research_synthesis, evidence, executionId)
      .synthesis ?? parseResearchSynthesis(live.data?.research_synthesis, evidence).synthesis;
  const evaluation = parseResearchEvaluation(
    durable.data?.research_evaluation ?? live.data?.research_evaluation,
    executionId,
    evidence
  );
  const output = parseResearchResult(live.data?.output);
  const outputText =
    output.resultText ??
    (output.kind === 'text' || output.kind === 'structured' ? output.raw : undefined);

  // The process-local read reflects a terminal in-process run immediately; the
  // durable journal can lag by a moment. Prefer live, then fall back to the
  // durable record (the only read that survives a restart).
  const state = live.data?.status ?? durable.data?.state ?? 'unknown';
  const terminal = isTerminal(state);
  const createdAt = durable.data?.created_at;
  const completedAt = durable.data?.completed_at;
  const duration =
    live.data?.duration_ms ??
    (createdAt && completedAt
      ? new Date(completedAt).getTime() - new Date(createdAt).getTime()
      : undefined);
  const title = record?.objective ?? `Execution ${shortId(executionId)}`;
  const division = durable.data?.division_id ?? '—';
  const errorText = live.data?.error?.message ?? durable.data?.error_class;
  const traceEntries = trace.data?.entries ?? [];

  return (
    <div className="page detail">
      <button className="back" type="button" onClick={onBack}>
        <Icon name="arrow-left" size={14} />
        All runs
      </button>

      <header className="detail-head">
        <div>
          <p className="eyebrow">{record ? `${MODES[record.mode].title} run` : 'Execution'}</p>
          <h2>{title}</h2>
        </div>
        <div className="detail-actions">
          <StatusBadge state={state} />
          {!terminal && !confirmCancel && (
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setConfirmCancel(true)}>
              <Icon name="close" size={14} />
              Cancel
            </button>
          )}
          {!terminal && confirmCancel && (
            <>
              <button
                className="btn btn-danger btn-sm"
                type="button"
                onClick={() => cancel.mutate({ id: executionId, businessId })}
                disabled={cancel.isPending}
              >
                {cancel.isPending ? 'Cancelling…' : 'Confirm cancel'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => setConfirmCancel(false)}
                disabled={cancel.isPending}
              >
                Keep running
              </button>
            </>
          )}
        </div>
      </header>

      <dl className="meta-grid">
        <div className="meta-item">
          <dt>Execution</dt>
          <dd className="mono" title={executionId}>
            {shortId(executionId, 14)}
          </dd>
        </div>
        <div className="meta-item">
          <dt>State</dt>
          <dd>{statusLabel(state)}</dd>
        </div>
        <div className="meta-item">
          <dt>Division</dt>
          <dd>{division === '—' ? 'General' : division}</dd>
        </div>
        <div className="meta-item">
          <dt>Created</dt>
          <dd>{formatDate(createdAt)}</dd>
        </div>
        <div className="meta-item">
          <dt>Completed</dt>
          <dd>{formatDate(completedAt)}</dd>
        </div>
        <div className="meta-item">
          <dt>Duration</dt>
          <dd>{formatDuration(duration)}</dd>
        </div>
      </dl>

      {cancel.error && (
        <div className="alert" role="alert" style={{ marginTop: 16 }}>
          <Icon name="alert" size={15} />
          <span>{cancel.error.message}</span>
        </div>
      )}

      {errorText && (
        <div className="alert" role="alert" style={{ marginTop: 16 }}>
          <Icon name="alert" size={15} />
          <span>{errorText}</span>
        </div>
      )}

      <div className="workspace-grid">
        <div className="stack">
          {!terminal && !errorText && (
            <section className="panel">
              <div className="empty">
                <span className="spinner" aria-hidden="true" />
                <strong>NEXUS is working</strong>
                <p>This page updates itself. You can leave; the run keeps its state.</p>
              </div>
            </section>
          )}

          {outputText && (
            <section className="section">
              <h3>Output</h3>
              <p className="prose">{outputText}</p>
              {Object.keys(output.metrics).length > 0 && (
                <div className="chips" style={{ marginTop: 12 }}>
                  {Object.entries(output.metrics).map(([key, value]) => (
                    <span className="chip" key={key}>
                      {key.replace(/([A-Z])/g, ' $1').toLowerCase()} {value}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {synthesis && (
            <section className="section">
              <h3>Research synthesis</h3>
              <div className="panel" style={{ padding: 16 }}>
                <div className="approval-top">
                  <span className="chip" data-status={synthesis.status === 'complete' ? 'pass' : 'warn'}>
                    {synthesis.status}
                  </span>
                </div>
                <p className="prose" style={{ marginTop: 10 }}>
                  {synthesis.summary}
                </p>

                {synthesis.evidenceBacked.length > 0 && (
                  <div className="section">
                    <h3>Evidence-backed</h3>
                    <ul className="statement-list">
                      {synthesis.evidenceBacked.map((item) => (
                        <li className="statement" key={item.statement}>
                          {item.statement}
                          <span className="citations">
                            {item.citations.map((citation) => (
                              <span
                                className="citation"
                                key={citation.sourceId}
                                title={citation.source.title}
                              >
                                {citation.sourceId}
                              </span>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {synthesis.inferences.length > 0 && (
                  <div className="section">
                    <h3>Inference, not sourced</h3>
                    <ul className="statement-list">
                      {synthesis.inferences.map((item) => (
                        <li className="statement" key={item}>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {synthesis.conflicts.length > 0 && (
                  <div className="section">
                    <h3>Sources disagree</h3>
                    <ul className="statement-list">
                      {synthesis.conflicts.map((item) => (
                        <li className="statement" key={item.statement}>
                          {item.statement}
                          <span className="citations">
                            {item.citations.map((citation) => (
                              <span className="citation" key={citation.sourceId}>
                                {citation.sourceId}
                              </span>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {synthesis.unresolvedQuestions.length > 0 && (
                  <div className="section">
                    <h3>Still unresolved</h3>
                    <ul className="statement-list">
                      {synthesis.unresolvedQuestions.map((item) => (
                        <li className="statement" key={item}>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {evaluation && (
            <section className="section">
              <h3>Quality check</h3>
              <div className="panel" style={{ padding: 16 }}>
                <div className="chips">
                  <span
                    className="chip"
                    data-status={
                      evaluation.status === 'passed'
                        ? 'pass'
                        : evaluation.status === 'failed'
                          ? 'fail'
                          : 'warn'
                    }
                  >
                    {evaluation.status}
                  </span>
                  {evaluation.dimensions.map((dimension) => (
                    <span
                      className="chip"
                      key={dimension.id}
                      data-status={
                        dimension.status === 'pass'
                          ? 'pass'
                          : dimension.status === 'fail'
                            ? 'fail'
                            : dimension.status === 'warn'
                              ? 'warn'
                              : undefined
                      }
                      title={dimension.status}
                    >
                      {dimension.id.replaceAll('_', ' ')}
                    </span>
                  ))}
                </div>
                {evaluation.findings.length > 0 && (
                  <ul className="statement-list" style={{ marginTop: 12 }}>
                    {evaluation.findings.map((finding) => (
                      <li className="statement" key={`${finding.code}-${finding.message}`}>
                        <span className="chip" data-status={finding.severity === 'error' ? 'fail' : 'warn'}>
                          {finding.dimension.replaceAll('_', ' ')}
                        </span>{' '}
                        {finding.message}
                      </li>
                    ))}
                  </ul>
                )}
                {evaluation.limitations.length > 0 && (
                  <p className="field-hint" style={{ marginTop: 10 }}>
                    {evaluation.limitations.join(' ')}
                  </p>
                )}
              </div>
            </section>
          )}

          {evidence.present && evidence.sources.length > 0 && (
            <section className="section">
              <h3>Sources · {evidence.sources.length}</h3>
              <div className="source-grid">
                {evidence.sources.map((source) => {
                  const safe = isSafeExternalUrl(source.url);
                  return (
                    <a
                      className="source"
                      key={source.id ?? source.url}
                      href={safe ? source.url : undefined}
                      target={safe ? '_blank' : undefined}
                      rel={safe ? 'noreferrer noopener' : undefined}
                    >
                      <strong>{source.title}</strong>
                      <span>
                        {source.source}
                        {source.id ? ` · ${source.id}` : ''}
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {traceEntries.length > 0 && (
            <details className="trace">
              <summary>Trace · {traceEntries.length} events</summary>
              <div className="trace-body">
                {traceEntries.map((entry) => (
                  <div className="trace-row" key={entry.event_id}>
                    <time dateTime={entry.timestamp}>
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </time>
                    <div>
                      <strong>{entry.type}</strong>
                      <p>{entry.source}</p>
                      {entry.data && Object.keys(entry.data).length > 0 && (
                        <p>
                          {Object.entries(entry.data)
                            .map(([key, value]) => `${key}=${value}`)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}

          {!terminal && traceEntries.length === 0 && !outputText && !synthesis && (
            <p className="field-hint">Details appear as the run produces them.</p>
          )}
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Run facts</h2>
            </div>
            <dl className="kv" style={{ padding: '0 18px 18px' }}>
              <dt>Execution</dt>
              <dd className="mono" title={executionId}>
                {shortId(executionId, 20)}
              </dd>
              <dt>Source</dt>
              <dd>{durable.data?.source ?? '—'}</dd>
              <dt>Mode</dt>
              <dd>{record ? MODES[record.mode].title : '—'}</dd>
              <dt>Recovered</dt>
              <dd>{durable.data?.recovery?.recovered ? 'Yes' : 'No'}</dd>
            </dl>
          </section>

          {(durable.data?.approvals?.length ?? 0) > 0 && (
            <section className="panel">
              <div className="panel-head">
                <h2>Approvals</h2>
              </div>
              <div className="approvals">
                {durable.data?.approvals?.map((approval) => (
                  <div className="approval" key={approval.approval_id}>
                    <div className="approval-top">
                      <span className="badge" data-state={approval.outcome}>
                        {approval.outcome}
                      </span>
                      <time dateTime={approval.decided_at}>{formatDate(approval.decided_at)}</time>
                    </div>
                    <p className="approval-meta mono">{shortId(approval.approval_id)}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
