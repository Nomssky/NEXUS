import React, { useState } from 'react';
import { useAgents, useHealth, useStatus, useTools } from '../api/hooks';
import { Icon } from '../components/Icon';
import { useAuth } from '../lib/auth';
import { formatUptime } from '../lib/format';

export const Settings: React.FC = () => {
  const { actorId, businessId, controlKey, setControlKey, signOut } = useAuth();
  const [key, setKey] = useState('');
  const health = useHealth();
  const status = useStatus();
  const agents = useAgents(businessId);
  const tools = useTools(businessId);

  const components = Object.entries(status.data?.components ?? {});

  const saveKey = (event: React.FormEvent) => {
    event.preventDefault();
    if (!key.trim()) return;
    setControlKey(key);
    setKey('');
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Who can do what</h1>
          <p className="lede">
            The console holds no policy of its own. Everything here is read from
            the running backend; the operator key only unlocks control-plane reads.
          </p>
        </div>
      </header>

      <div className="workspace-grid">
        <div className="stack">
          <section className="panel set-card" aria-labelledby="connection-title">
            <h2 id="connection-title">Connection</h2>
            <p>The gateway is the only path to work, policy and state.</p>
            <dl className="kv">
              <dt>Status</dt>
              <dd>
                {health.isSuccess ? health.data.status : health.isLoading ? 'Checking…' : 'Unreachable'}
              </dd>
              <dt>Engine</dt>
              <dd className="mono">{status.data?.status ?? '—'}</dd>
              <dt>Uptime</dt>
              <dd>{formatUptime(health.data?.started_at)}</dd>
              <dt>Actor</dt>
              <dd className="mono">{actorId}</dd>
              <dt>Business</dt>
              <dd className="mono">{businessId}</dd>
            </dl>

            {components.length > 0 && (
              <div className="rows">
                {components.map(([name, component]) => (
                  <div className="row" key={name}>
                    <div className="row-main">
                      <strong>{name}</strong>
                      {component.details && <span>{component.details}</span>}
                    </div>
                    <div className="row-end">
                      <span className="badge" data-state={component.status === 'ok' || component.status === 'healthy' ? 'completed' : 'failed'}>
                        {component.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="form-actions">
              <button className="btn btn-secondary btn-sm" type="button" onClick={signOut}>
                <Icon name="logout" size={14} />
                Sign out
              </button>
            </div>
          </section>

          <section className="panel set-card" aria-labelledby="agents-title">
            <div className="panel-head" style={{ padding: 0 }}>
              <h2 id="agents-title">Agents</h2>
              <span className="badge">{agents.data?.agents.length ?? 0}</span>
            </div>
            <p>Registered workers. Suspended or archived agents cannot pick up new work.</p>
            {agents.isLoading && <p className="field-hint">Loading agents…</p>}
            {agents.isError && <p className="field-hint">Agent registry unavailable.</p>}
            <div className="rows">
              {agents.data?.agents.map((agent) => (
                <div className="row" key={agent.id}>
                  <div className="row-main">
                    <strong>{agent.name}</strong>
                    <span>
                      {agent.id} · {agent.capabilities.length} capabilities ·{' '}
                      {agent.allowed_tools.length} tools
                    </span>
                  </div>
                  <div className="row-end">
                    <span className="badge" data-state={agent.status === 'active' ? 'completed' : undefined}>
                      {agent.status}
                    </span>
                  </div>
                </div>
              ))}
              {!agents.isLoading && !agents.isError && (agents.data?.agents.length ?? 0) === 0 && (
                <p className="field-hint">No agents registered yet. An operator can add one through the API.</p>
              )}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel set-card" aria-labelledby="operator-title">
            <h2 id="operator-title">Control plane</h2>
            <p>
              Some reads — configuration, capabilities, policy — require the
              operator key. It stays in this tab and is never persisted.
            </p>

            {controlKey ? (
              <div className="rows">
                <div className="row">
                  <div className="row-main">
                    <strong>Operator key set</strong>
                    <span>Control-plane reads are unlocked for this tab.</span>
                  </div>
                  <div className="row-end">
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => setControlKey('')}>
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form className="toolbar" onSubmit={saveKey}>
                <label className="sr-only" htmlFor="control-key">
                  Control plane API key
                </label>
                <input
                  id="control-key"
                  className="input"
                  type="password"
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                  placeholder="X-API-Key value"
                  autoComplete="off"
                />
                <button className="btn btn-secondary btn-sm" type="submit" disabled={!key.trim()}>
                  Save key
                </button>
              </form>
            )}

            <p className="field-hint" style={{ marginTop: 12 }}>
              The key is sent as <span className="mono">X-API-Key</span> on control
              endpoints only. Ordinary runs use the signed-in actor's credential.
            </p>
          </section>

          <section className="panel set-card" aria-labelledby="tools-title">
            <div className="panel-head" style={{ padding: 0 }}>
              <h2 id="tools-title">Tool catalogue</h2>
              <span className="badge">{tools.data?.tools.length ?? 0}</span>
            </div>
            <p>Every tool call is policy-checked and recorded with its effect class.</p>
            {tools.isLoading && <p className="field-hint">Loading tools…</p>}
            {tools.isError && <p className="field-hint">Tool catalogue unavailable.</p>}
            <div className="rows">
              {tools.data?.tools.map((tool) => (
                <div className="row" key={tool.tool_id}>
                  <div className="row-main">
                    <strong>{tool.name}</strong>
                    <span>
                      {tool.category} · {tool.supported_operations.length} operations
                    </span>
                  </div>
                  <div className="row-end">
                    <span className="badge">
                      {tool.capability_state && tool.capability_state !== 'enabled'
                        ? tool.capability_state
                        : tool.side_effect_class}
                    </span>
                  </div>
                </div>
              ))}
              {!tools.isLoading && !tools.isError && (tools.data?.tools.length ?? 0) === 0 && (
                <p className="field-hint">No tools are enabled for this business.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
