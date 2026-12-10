import React, { useState } from 'react';
import { Icon } from '../components/Icon';
import { useAuth } from '../lib/auth';

export const SignIn: React.FC = () => {
  const { actorId: savedActor, businessId: savedBusiness, signIn, error, pending } = useAuth();
  const [actorId, setActorId] = useState(savedActor);
  const [credential, setCredential] = useState('');
  const [businessId, setBusinessId] = useState(savedBusiness);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void signIn(actorId, credential, businessId);
  };

  return (
    <div className="auth">
      <section className="auth-brand">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            N
          </div>
          <div className="brand-text">
            <strong>NEXUS</strong>
            <small>Autonomous company</small>
          </div>
        </div>

        <h1>
          Your company works.
          <br />
          You <em>observe.</em>
        </h1>
        <p className="auth-lede">
          Divisions set their own goals, employees execute through governed
          tools, and every cycle lands as a report. You step in only where
          authority ends.
        </p>

        <ul className="auth-points">
          <li>
            <Icon name="cpu" size={16} />
            Every room works its goal on a cadence, without a prompt.
          </li>
          <li>
            <Icon name="inbox" size={16} />
            Outcomes arrive as reports: what changed and what it cost.
          </li>
          <li>
            <Icon name="shield" size={16} />
            Default deny. Anything outside delegated authority waits for you.
          </li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">Sign in</p>
          <h2>Owner access</h2>
          <p>
            Credentials are checked against the backend. They stay in this tab
            and are never written to disk.
          </p>

          {error && (
            <div className="alert" role="alert" style={{ marginTop: 16 }}>
              <Icon name="alert" size={15} />
              <span>{error}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={submit}>
            <div className="field">
              <label className="field-label" htmlFor="actor">
                Actor ID
              </label>
              <input
                id="actor"
                className="input"
                value={actorId}
                onChange={(event) => setActorId(event.target.value)}
                autoComplete="username"
                placeholder="nx:human:bootstrap"
                required
                disabled={pending}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="credential">
                Credential
              </label>
              <input
                id="credential"
                className="input"
                type="password"
                value={credential}
                onChange={(event) => setCredential(event.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                required
                disabled={pending}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="business">
                Business ID
              </label>
              <input
                id="business"
                className="input"
                value={businessId}
                onChange={(event) => setBusinessId(event.target.value)}
                autoComplete="organization"
                placeholder="default"
                required
                disabled={pending}
              />
            </div>

            <button className="btn btn-primary" type="submit" disabled={pending}>
              {pending && <span className="spinner" aria-hidden="true" />}
              {pending ? 'Checking access…' : 'Enter console'}
            </button>
          </form>

          <p className="auth-note">
            The bootstrap credential comes from{' '}
            <code>NEXUS_BOOTSTRAP_CREDENTIAL</code>. If you have not started the
            backend, run <code>make run</code> first.
          </p>
          <p className="auth-foot">NEXUS runs locally. Nothing leaves this machine unless a policy allows it.</p>
        </div>
      </section>
    </div>
  );
};
