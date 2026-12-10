import React from 'react';
import { useHealth } from '../api/hooks';
import { initials } from '../lib/format';
import { Icon, type IconName } from './Icon';

export type Section = 'workspace' | 'inbox' | 'settings';

interface NavItem {
  id: Section;
  label: string;
  icon: IconName;
}

const NAV: NavItem[] = [
  { id: 'workspace', label: 'Workspace', icon: 'command' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const TITLES: Record<Section, string> = {
  workspace: 'Workspace',
  inbox: 'Inbox',
  settings: 'Settings',
};

interface ShellProps {
  section: Section;
  onNavigate: (section: Section) => void;
  approvalCount: number;
  businessId: string;
  actorId: string;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({
  section,
  onNavigate,
  approvalCount,
  businessId,
  actorId,
  onSignOut,
  children,
}) => {
  const health = useHealth();
  const online = health.isSuccess && health.data.status !== 'unhealthy';

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            N
          </div>
          <div className="brand-text">
            <strong>NEXUS</strong>
            <small>Autonomous company</small>
          </div>
        </div>

        <nav className="nav" aria-label="Primary">
          <div className="nav-group">
            <p className="nav-label">Operate</p>
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                aria-current={section === item.id ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
                {item.id === 'inbox' && approvalCount > 0 && (
                  <span className="nav-count" aria-label={`${approvalCount} awaiting approval`}>
                    {approvalCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>

        <div className="sidebar-foot">
          <div className="conn" aria-live="polite">
            <span className="dot" data-state={online ? 'online' : undefined} aria-hidden="true" />
            <span className="conn-text">
              {health.isLoading ? 'Checking backend' : online ? 'Backend online' : 'Backend unreachable'}
            </span>
          </div>
          <div className="user">
            <span className="avatar" aria-hidden="true">
              {initials(actorId)}
            </span>
            <div className="user-meta">
              <strong>{actorId}</strong>
              <small>{businessId}</small>
            </div>
            <button className="logout" type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out">
              <Icon name="logout" size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <span>NEXUS</span>
            <span aria-hidden="true">/</span>
            <strong>{TITLES[section]}</strong>
          </div>
          <div className="topbar-actions">
            <span className="pill">
              <span className="dot" data-state={online ? 'online' : undefined} aria-hidden="true" />
              {online ? 'Live' : health.isLoading ? 'Connecting' : 'Offline'}
            </span>
            <span className="pill">
              <Icon name="shield" size={13} />
              {businessId}
            </span>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Primary mobile">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <Icon name={item.icon} size={15} />
              {item.label}
              {item.id === 'inbox' && approvalCount > 0 && <span className="nav-count">{approvalCount}</span>}
            </button>
          ))}
        </nav>

        <main className="content">{children}</main>
      </div>
    </div>
  );
};
