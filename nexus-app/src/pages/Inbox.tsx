import React, { useState } from 'react';
import { useApprovals, useCompanyReports } from '../api/hooks';
import { ApprovalCard } from '../components/ApprovalCard';
import { Icon } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { errorMessage, formatDate, formatDuration, initials, reportText } from '../lib/format';

interface InboxProps {
  businessId: string;
}

export const Inbox: React.FC<InboxProps> = ({ businessId }) => {
  const [tab, setTab] = useState<'reports' | 'waiting' | 'decided'>('reports');
  const approvals = useApprovals(businessId);
  const reports = useCompanyReports(businessId);

  const all = approvals.data?.approvals ?? [];
  const pending = all.filter((approval) => approval.status === 'PENDING');
  const decided = all.filter((approval) => approval.status !== 'PENDING');
  const list = reports.data?.reports ?? [];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Inbox</p>
          <h1>What your company delivered</h1>
          <p className="lede">
            Employees report the outcome of every goal cycle. Anything outside
            delegated authority still waits here for your decision.
          </p>
        </div>
        <div className="page-meta">
          <span className="pill">
            <Icon name="clock" size={13} />
            {pending.length} waiting
          </span>
        </div>
      </header>

      <div className="seg" style={{ marginBottom: 20 }}>
        <button type="button" aria-pressed={tab === 'reports'} onClick={() => setTab('reports')}>
          Reports
          <span style={{ color: 'var(--text-3)' }}>{list.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'waiting'} onClick={() => setTab('waiting')}>
          Waiting
          <span style={{ color: 'var(--text-3)' }}>{pending.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'decided'} onClick={() => setTab('decided')}>
          Decided
          <span style={{ color: 'var(--text-3)' }}>{decided.length}</span>
        </button>
      </div>

      <section className="panel">
        {tab === 'reports' && (
          <>
            {reports.isLoading && (
              <div className="empty">
                <span className="spinner" aria-hidden="true" />
                <strong>Reading the reports</strong>
              </div>
            )}

            {reports.isError && (
              <div className="alert" role="alert" style={{ margin: 16 }}>
                <Icon name="alert" size={15} />
                <span>{errorMessage(reports.error)}</span>
              </div>
            )}

            {!reports.isLoading && !reports.isError && list.length === 0 && (
              <div className="empty">
                <Icon name="inbox" size={22} />
                <strong>No reports yet</strong>
                <p>Employees report here after their first goal cycle completes.</p>
              </div>
            )}

            {!reports.isLoading && !reports.isError && list.length > 0 && (
              <div className="reports">
                {list.map((report) => (
                  <article className="report" key={report.id}>
                    <div className="report-head">
                      <div className="report-who">
                        <span className="avatar" aria-hidden="true">
                          {initials(report.agent_name)}
                        </span>
                        <div>
                          <strong>{report.agent_name}</strong>
                          <p className="field-hint">
                            {report.agent_role ? `${report.agent_role} · ` : ''}
                            {report.division_name}
                          </p>
                        </div>
                      </div>
                      <div className="row-end">
                        <StatusBadge state={report.status} />
                        <time dateTime={report.completed_at}>{formatDate(report.completed_at)}</time>
                      </div>
                    </div>

                    <p className="report-goal">{report.goal_title}</p>
                    {report.summary && <p className="report-summary">{reportText(report.summary)}</p>}
                    {report.error && (
                      <p className="report-error">
                        <Icon name="alert" size={13} />
                        {report.error}
                      </p>
                    )}

                    <footer className="report-foot">
                      <span>{report.objective}</span>
                      <span>{formatDuration(report.duration_ms)}</span>
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'waiting' && (
          <>
            {approvals.isLoading && (
              <div className="empty">
                <span className="spinner" aria-hidden="true" />
                <strong>Checking the queue</strong>
              </div>
            )}

            {approvals.isError && (
              <div className="alert" role="alert" style={{ margin: 16 }}>
                <Icon name="alert" size={15} />
                <span>The approval queue could not be read. Check the backend connection.</span>
              </div>
            )}

            {!approvals.isLoading && !approvals.isError && (
              pending.length === 0 ? (
                <div className="empty">
                  <Icon name="check" size={22} />
                  <strong>Nothing is waiting</strong>
                  <p>NEXUS is running inside its delegated authority.</p>
                </div>
              ) : (
                <div className="approvals">
                  {pending.map((approval) => (
                    <ApprovalCard key={approval.entity_id} approval={approval} businessId={businessId} detailed />
                  ))}
                </div>
              )
            )}
          </>
        )}

        {tab === 'decided' && (
          <>
            {!approvals.isLoading && !approvals.isError && decided.length === 0 && (
              <div className="empty">
                <Icon name="inbox" size={22} />
                <strong>No decisions yet</strong>
                <p>Decided requests keep their outcome and reason here.</p>
              </div>
            )}

            {!approvals.isLoading && !approvals.isError && decided.length > 0 && (
              <div className="decided">
                {decided.map((approval) => (
                  <div className="decided-row" key={approval.entity_id}>
                    <div style={{ minWidth: 0 }}>
                      <p>{approval.requested_action}</p>
                      <p className="field-hint">
                        {approval.requester_id}
                        {approval.decision_rationale ? ` · ${approval.decision_rationale}` : ''}
                      </p>
                    </div>
                    <div className="row-end">
                      <span
                        className="badge"
                        data-state={approval.status === 'APPROVED' ? 'completed' : approval.status === 'DENIED' ? 'failed' : undefined}
                      >
                        {approval.status.toLowerCase()}
                      </span>
                      <time dateTime={approval.decided_at}>{formatDate(approval.decided_at)}</time>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
