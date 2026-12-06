import React, { useState } from 'react';
import { useApprovals } from '../api/hooks';
import { ApprovalCard } from '../components/ApprovalCard';
import { Icon } from '../components/Icon';
import { formatDate } from '../lib/format';

interface InboxProps {
  businessId: string;
}

export const Inbox: React.FC<InboxProps> = ({ businessId }) => {
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const approvals = useApprovals(businessId);

  const all = approvals.data?.approvals ?? [];
  const pending = all.filter((approval) => approval.status === 'PENDING');
  const decided = all.filter((approval) => approval.status !== 'PENDING');

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Inbox</p>
          <h1>Decisions that need a human</h1>
          <p className="lede">
            Nothing outside delegated authority runs until you decide. Every
            decision carries a reason and lands in the audit trail.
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
        <button type="button" aria-pressed={tab === 'pending'} onClick={() => setTab('pending')}>
          Waiting
          <span style={{ color: 'var(--text-3)' }}>{pending.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'decided'} onClick={() => setTab('decided')}>
          Decided
          <span style={{ color: 'var(--text-3)' }}>{decided.length}</span>
        </button>
      </div>

      <section className="panel">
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

        {!approvals.isLoading && !approvals.isError && tab === 'pending' && (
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

        {!approvals.isLoading && !approvals.isError && tab === 'decided' && (
          decided.length === 0 ? (
            <div className="empty">
              <Icon name="inbox" size={22} />
              <strong>No decisions yet</strong>
              <p>Decided requests keep their outcome and reason here.</p>
            </div>
          ) : (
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
          )
        )}
      </section>
    </div>
  );
};
