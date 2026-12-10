import React from 'react';
import { useCompanyOffice } from '../api/hooks';
import { Icon } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { errorMessage, formatRelative, initials, reportText } from '../lib/format';

interface WorkspaceProps {
  businessId: string;
  onOpenInbox: () => void;
}

function untilLabel(value?: string): string {
  if (!value) return '—';
  const diff = new Date(value).getTime() - Date.now();
  if (Number.isNaN(diff)) return '—';
  if (diff <= 0) return 'now';
  const minutes = Math.ceil(diff / 60_000);
  if (minutes < 60) return `in ${minutes}m`;
  return `in ${Math.ceil(minutes / 60)}h`;
}

export const Workspace: React.FC<WorkspaceProps> = ({ businessId, onOpenInbox }) => {
  const office = useCompanyOffice(businessId);
  const rooms = office.data?.rooms ?? [];
  const autonomy = office.data?.autonomy;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Office</p>
          <h1>Your company is at work</h1>
          <p className="lede">
            Every room runs its own goal through governed work. You observe the
            office and read what each employee delivered — no prompting required.
          </p>
        </div>
        <div className="page-meta">
          <span className="pill">
            <span className="dot" data-state={autonomy?.enabled ? 'online' : 'pending'} />
            {autonomy?.enabled ? 'Autonomous' : 'Observation only'}
          </span>
          <button type="button" className="btn btn-ghost" onClick={onOpenInbox}>
            <Icon name="inbox" size={15} />
            Reports
          </button>
        </div>
      </header>

      <div className="company-stats">
        <div className="stat">
          <span className="stat-label">Rooms</span>
          <strong>{rooms.length}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Working now</span>
          <strong>{office.data?.active_runs ?? 0}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Reports today</span>
          <strong>{office.data?.reports_today ?? 0}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Cadence</span>
          <strong>{autonomy?.tick_seconds ? `${autonomy.tick_seconds}s` : '—'}</strong>
        </div>
      </div>

      {office.isLoading && (
        <section className="panel">
          <div className="empty">
            <span className="spinner" aria-hidden="true" />
            <strong>Opening the office</strong>
          </div>
        </section>
      )}

      {office.isError && (
        <div className="alert" role="alert">
          <Icon name="alert" size={15} />
          <span>{errorMessage(office.error)}</span>
        </div>
      )}

      {!office.isLoading && !office.isError && rooms.length === 0 && (
        <section className="panel">
          <div className="empty">
            <Icon name="meeting" size={22} />
            <strong>No rooms yet</strong>
            <p>
              The autonomous company is not configured for this business. Start NEXUS
              with autonomy enabled to seed divisions, employees and goals.
            </p>
          </div>
        </section>
      )}

      {rooms.length > 0 && (
        <div className="office-grid">
          {rooms.map((room) => {
            const working = room.employees.some((employee) => employee.status === 'working');
            const report = room.last_report;
            return (
              <article className="room card" key={room.division_id}>
                <div className="room-head">
                  <div>
                    <p className="room-kicker">
                      <span className="dot" data-state={working ? 'running' : 'online'} />
                      {working ? 'Working' : 'Room ready'}
                    </p>
                    <h2>{room.name}</h2>
                  </div>
                  {report && <StatusBadge state={report.status} />}
                </div>

                <div className="room-goal">
                  <p className="stat-label">Goal</p>
                  <h3>{room.goal.title}</h3>
                  <p>{room.goal.instruction}</p>
                </div>

                <div className="crew">
                  {room.employees.map((employee) => (
                    <div className="employee" key={employee.id}>
                      <span className="avatar" aria-hidden="true">
                        {initials(employee.name)}
                      </span>
                      <div className="employee-main">
                        <div className="employee-line">
                          <strong>{employee.name}</strong>
                          <span>{employee.role ?? 'Employee'}</span>
                        </div>
                        {employee.current_task ? (
                          <p className="work-line">
                            <span className="dot" data-state="running" />
                            {employee.current_task.objective}
                          </p>
                        ) : (
                          <p className="work-line idle">
                            {employee.last_report_at
                              ? `Delivered ${formatRelative(employee.last_report_at)}`
                              : 'Waiting for the next cycle'}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {report && (
                  <button type="button" className="room-report" onClick={onOpenInbox}>
                    <span className="stat-label">Latest report · {room.name}</span>
                    <p>{reportText(report.summary) || report.error || 'No summary returned.'}</p>
                  </button>
                )}

                <footer className="room-foot">
                  <span>
                    {room.stats.completed_today} done · {room.stats.failed_today} failed today
                  </span>
                  <span>Next cycle {untilLabel(room.goal.next_run_at)}</span>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
