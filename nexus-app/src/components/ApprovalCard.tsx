import React, { useState } from 'react';
import { useApproveApproval, useDenyApproval } from '../api/hooks';
import type { Approval } from '../types/api';
import { errorMessage, formatRelative } from '../lib/format';
import { Icon } from './Icon';
import { StatusBadge } from './StatusBadge';

interface ApprovalCardProps {
  approval: Approval;
  businessId: string;
  detailed?: boolean;
}

export const ApprovalCard: React.FC<ApprovalCardProps> = ({ approval, businessId, detailed }) => {
  const [decision, setDecision] = useState<'approve' | 'deny' | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const approve = useApproveApproval();
  const deny = useDenyApproval();
  const pending = approve.isPending || deny.isPending;
  const open = approval.status === 'PENDING';

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!decision) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('Give a reason (at least 3 characters) so the decision is auditable.');
      return;
    }
    setError(null);
    const mutation = decision === 'approve' ? approve : deny;
    mutation.mutate(
      { id: approval.entity_id, businessId, request: { reason: trimmed } },
      {
        onSuccess: () => {
          setDecision(null);
          setReason('');
        },
        onError: (cause) => setError(errorMessage(cause)),
      }
    );
  };

  return (
    <article className="approval">
      <div className="approval-top">
        <StatusBadge state={approval.status.toLowerCase()} />
        <time dateTime={approval.created_at}>{formatRelative(approval.created_at)}</time>
      </div>
      <h3>{approval.requested_action}</h3>
      <p className="approval-meta">
        {approval.requester_id}
        {approval.scope ? ` · ${approval.scope}` : ''}
        {approval.policy_ref ? ` · policy ${approval.policy_ref}` : ''}
      </p>
      {detailed && approval.authority_context && (
        <p className="approval-meta">{approval.authority_context}</p>
      )}
      {detailed && open && (
        <p className="approval-meta">
          {approval.self_approval_prohibited
            ? 'Self-approval is prohibited for this request.'
            : 'Self-approval is allowed for this request.'}
          {approval.delegation_allowed ? ' Delegation is allowed.' : ' Delegation is not allowed.'}
        </p>
      )}

      {open && !decision && (
        <div className="approval-actions">
          <button className="btn btn-primary btn-sm" type="button" onClick={() => setDecision('approve')}>
            <Icon name="check" size={14} />
            Approve
          </button>
          <button className="btn btn-secondary btn-sm" type="button" onClick={() => setDecision('deny')}>
            <Icon name="close" size={14} />
            Deny
          </button>
        </div>
      )}

      {open && decision && (
        <form className="decision" onSubmit={submit}>
          <label className="sr-only" htmlFor={`reason-${approval.entity_id}`}>
            Decision reason
          </label>
          <input
            id={`reason-${approval.entity_id}`}
            className="input"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
            placeholder={decision === 'approve' ? 'Why is this safe to allow?' : 'Why should this be denied?'}
            autoFocus
            disabled={pending}
          />
          {error && (
            <p className="alert" role="alert">
              <Icon name="alert" size={14} />
              <span>{error}</span>
            </p>
          )}
          <div className="decision-actions">
            <button className={decision === 'approve' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'} type="submit" disabled={pending}>
              {pending && <span className="spinner" aria-hidden="true" />}
              {decision === 'approve' ? 'Confirm approval' : 'Confirm denial'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              disabled={pending}
              onClick={() => {
                setDecision(null);
                setReason('');
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
};
