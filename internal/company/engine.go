package company

import (
	"github.com/Nomssky/NEXUS/internal/agentintel"
	"github.com/Nomssky/NEXUS/internal/core"
	"github.com/Nomssky/NEXUS/internal/foundation/security"
)

// EngineWork is the production Work adapter: it submits the goal objective
// through the canonical request pipeline with the intelligence handler, then
// reads the terminal result back from the engine. Admission, governance,
// approval and cancellation are the engine's, not this package's.
type EngineWork struct {
	Engine *core.Engine
	Intel  *agentintel.Runtime
}

func (w *EngineWork) Submit(businessID, divisionID, actorID, agentID, objective string) (string, error) {
	id, err := security.NewID("company")
	if err != nil {
		return "", err
	}
	obj := agentintel.Objective{
		ObjectiveID: id,
		RequestID:   id,
		Description: objective,
		Context:     map[string]string{"agent_id": agentID, "source": "autonomy"},
	}
	ctx := core.NewRequestContext(id, businessID, actorID)
	if divisionID != "" {
		ctx = ctx.WithDivision(divisionID)
	}
	req := &core.Request{
		ID:      id,
		Context: ctx,
		Intent:  objective,
		Input:   map[string]string{"agent_objective": agentintel.EncodeObjective(obj)},
		Handler: w.Intel.Handler(),
	}
	if err := w.Engine.SubmitRequest(req); err != nil {
		return "", err
	}
	return id, nil
}

func (w *EngineWork) Lookup(executionID string) (WorkResult, bool) {
	view := w.Engine.LookupExecution(executionID)
	if !view.Known() {
		return WorkResult{}, false
	}
	if view.Result == nil {
		return WorkResult{Done: false}, true
	}
	res := view.Result
	out := WorkResult{Done: true, Status: res.Status, Duration: res.Duration}
	if res.Outcome != nil {
		out.Summary = res.Outcome.Summary
	}
	if res.Error != nil {
		out.Error = res.Error.Message
	}
	return out, true
}
