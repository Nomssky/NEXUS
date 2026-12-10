# NEXUS

[![CI](https://github.com/Nomssky/NEXUS/actions/workflows/ci.yml/badge.svg)](https://github.com/Nomssky/NEXUS/actions/workflows/ci.yml)

NEXUS is a local-first runtime for an autonomous AI company: divisions run their
own goals, employees execute through governed tools, and the owner observes the
office and reads their reports. Anything outside delegated authority still stops
for approval, and work keeps running across restarts.

It is a framework, not a hosted product. One Go binary serves the API, the durable
store, the agent runtime and the event stream; the React app is the owner surface.

## Status

**v0.2.0 — pre-production.** The foundation is complete and tested: identity,
governance, approvals/escalations, durable execution, model routing, research with
citation audit, multi-business/division scoping, backup/restore and the control plane.

What it is not yet: there has been no live pilot against real model and web-search
providers, and there is no container image, TLS termination or deployment automation.
Treat the current release as an engineering baseline, not a production service.

## Capabilities

| Area | What works today |
|---|---|
| Runtime | Objectives, multi-step agents, delegation, cancellation, durable execution journal, restart recovery |
| Governance | Policies, scoped conditions, approvals, escalations, pause/resume control plane |
| Tools | Sandboxed filesystem, git, GitHub, HTTP, web search (Brave / Wikipedia / scripted) |
| Research | Evidence-backed synthesis, citation audit, comparison, quality evaluation |
| Models | OpenAI-compatible providers and local Ollama, routed by cost/latency/privacy/health |
| Organization | Identities, businesses, divisions, memberships, lifecycle and membership-scoped access |
| Operations | Atomic FileStore, backup/restore/retention tools, metrics, traces, SSE events |
| UI | Autonomous office: rooms, employees, goals and reports, approvals inbox, runtime settings |

## Quick start

Requires Go 1.27+, Node 22+ and `make`.

```bash
git clone https://github.com/Nomssky/NEXUS.git
cd NEXUS

# Secrets are environment-only; never commit them.
export NEXUS_BOOTSTRAP_CREDENTIAL="$(openssl rand -hex 32)"
export NEXUS_CONTROL_API_KEY="$(openssl rand -hex 32)"

# Deterministic providers: no external calls, no API keys.
export NEXUS_SEEDED_PROVIDER_MODE=scripted
export NEXUS_CAPABILITY_WEB=scripted

# Optional: set a durable data directory (empty = in-memory store).
export NEXUS_DATA_DIR="$PWD/.nexus-data"

# Optional: autonomy is on by default; NEXUS_AUTONOMY=off disables the loop.
export NEXUS_AUTONOMY=on

make run
```

The gateway listens on `127.0.0.1:8081`, health on `127.0.0.1:8080`.

```bash
# In a second terminal
cd nexus-app
npm ci
npm run dev          # http://127.0.0.1:3000
```

Sign in with actor `nx:human:bootstrap`, business `default` (override with
`NEXUS_BOOTSTRAP_BUSINESS`) and the bootstrap credential. To use real providers, configure
`models.providers` in a JSON config and set `NEXUS_CAPABILITY_WEB=brave` with
`BRAVE_API_KEY`; see [model routing](docs/model-routing.md) and
[web research](docs/web-research.md).

## Quality gates

```bash
make check     # gofmt, go vet, build, full Go test suite
make smoke     # isolated build -> boot -> health -> backup -> restore
make test-race # race detector

cd nexus-app && npm ci && npm run build && npm test
cd e2e && npm ci && npx playwright install --with-deps chromium && npx playwright test
```

CI runs the Go gates, the frontend build, and the Playwright suite on every push
and pull request.

## Repository map

```
cmd/                  nexus, nexus-backup, nexus-retention
internal/foundation/  config, identity, governance, store, event, model router, ...
internal/core/        objective admission, execution chain, approvals, escalation
internal/agentintel/  agent plan/execute loop, tools, memory, research
internal/capability/  tool adapters and web-search providers
internal/gateway/     authenticated HTTP/SSE surface
nexus-app/            React operator UI
contracts/            interface, schema and invariant contracts
Core/                 product architecture specifications
docs/                 runbooks, audits, milestone history
e2e/                  Playwright acceptance suite
planning/             milestone plan and dependency graph
```

## Documentation

- [Operations runbook](docs/operations-runbook.md) — backup, restore, rollback, secrets
- [Deployment preparation](docs/deployment-preparation.md) — host prerequisites and posture
- [HTTP gateway](docs/http-gateway.md) — routes, auth, errors, SSE
- [Full system audit](docs/FULL_SYSTEM_AUDIT.md) — findings and remediation status
- [Locked milestones](docs/LOCKED-milestones.md) — what is frozen and why

## Security

Authentication and business-scope enforcement are on by default; production
configuration refuses to disable them. Secrets are read from the environment and
are never written to config or logs. Report vulnerabilities privately via GitHub
Security Advisories rather than a public issue.

## License

MIT — see [LICENSE](LICENSE).
