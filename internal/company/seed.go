package company

import (
	"errors"
	"fmt"
	"hash/fnv"

	"github.com/Nomssky/NEXUS/internal/agentexec"
	"github.com/Nomssky/NEXUS/internal/foundation/identity"
)

// seedSpec is the starter company: one room per division, one employee per
// room, one recurring goal per employee. It is a seed, not a fixed roster —
// the owner can add rooms and employees through the existing APIs.
type seedSpec struct {
	key          string
	divisionName string
	agentName    string
	role         string
	capabilities []string
	goalTitle    string
	instruction  string
	cadence      int
	order        int
}

var starterCompany = []seedSpec{
	{
		key: "executive", divisionName: "Executive",
		agentName: "Aria", role: "Chief Executive Officer",
		capabilities: []string{"strategy", "planning", "reporting"},
		goalTitle:    "Set company direction",
		instruction: "Review the latest division reports in memory, decide this week's company priorities, " +
			"and write a short direction memo for the owner.",
		cadence: 86400, order: 0,
	},
	{
		key: "product", divisionName: "Product",
		agentName: "Dewi", role: "Product Manager",
		capabilities: []string{"product", "planning", "analysis"},
		goalTitle:    "Improve the product",
		instruction: "Review product progress in memory, choose the highest-impact improvement, " +
			"and write the decision and its rationale for the owner.",
		cadence: 43200, order: 1,
	},
	{
		key: "marketing", divisionName: "Marketing",
		agentName: "Maya", role: "Marketing Lead",
		capabilities: []string{"marketing", "content", "analysis"},
		goalTitle:    "Grow engagement and purchases",
		instruction: "Design this week's engagement campaign, record the plan in memory, " +
			"and report the expected effect on engagement and purchases.",
		cadence: 21600, order: 2,
	},
	{
		key: "it", divisionName: "IT",
		agentName: "Raka", role: "CTO",
		capabilities: []string{"engineering", "maintenance", "operations"},
		goalTitle:    "Keep software and website updated",
		instruction: "Review the website and software health, identify the next safe maintenance step, " +
			"record the recommendation in memory, and report it to the owner.",
		cadence: 43200, order: 3,
	},
}

// seedLocked creates the starter company once. Deterministic ids make a
// partial seed resumable: an already-created room or employee is reused
// instead of duplicated. Called with s.mu held.
//
// shortcut: seeded employees start with no tool grants, so a goal is analysis
// and a report rather than an external side effect. Upgrade when the owner has
// a policy for granting tools per division.
func (s *Service) seedLocked() error {
	if s.orgs == nil || s.agents == nil {
		return errors.New("autonomy: registries unavailable")
	}
	business, ok := s.orgs.GetBusiness(s.businessID)
	if !ok {
		return fmt.Errorf("autonomy: business %q does not exist", s.businessID)
	}
	now := s.now().UTC()

	for _, spec := range starterCompany {
		divisionID := seedID("division", s.businessID, spec.key)
		division, ok := s.orgs.GetDivision(divisionID)
		if !ok {
			var err error
			division, err = s.orgs.CreateDivision(identity.Division{
				SchemaVersion:   "1.0.0",
				EntityType:      "division",
				EntityID:        divisionID,
				BusinessID:      s.businessID,
				Name:            spec.divisionName,
				Status:          identity.DivisionActive,
				CreatedAt:       now,
				OwnerIdentityID: business.OwnerIdentityID,
			}, "runtime:autonomy")
			if err != nil {
				return fmt.Errorf("autonomy: create division %q: %w", spec.divisionName, err)
			}
		}

		agentID := seedID("agent", s.businessID, spec.key)
		if _, ok := s.agents.Get(agentID); !ok {
			if _, err := s.agents.Create(agentexec.Definition{
				SchemaVersion: "1.0.0",
				EntityType:    "agent",
				ID:            agentID,
				Name:          spec.agentName,
				Description:   spec.role,
				BusinessID:    s.businessID,
				DivisionID:    division.EntityID,
				Capabilities:  append([]string(nil), spec.capabilities...),
				Memory:        agentexec.MemoryConfig{Mode: "business"},
				Parameters:    map[string]string{"role": spec.role},
				Status:        agentexec.AgentActive,
			}, "runtime:autonomy"); err != nil {
				return fmt.Errorf("autonomy: create agent %q: %w", spec.agentName, err)
			}
		}

		goalID := seedID("goal", s.businessID, spec.key)
		if _, ok := s.goals[goalID]; ok {
			continue
		}
		goal := &Goal{
			SchemaVersion:  schemaVersion,
			ID:             goalID,
			BusinessID:     s.businessID,
			DivisionID:     division.EntityID,
			AgentID:        agentID,
			Title:          spec.goalTitle,
			Instruction:    spec.instruction,
			CadenceSeconds: spec.cadence,
			Order:          spec.order,
		}
		s.goals[goal.ID] = goal
		s.persistGoal(goal)
	}
	s.seeded = true
	return nil
}

// seedID keeps seeding idempotent across restarts and independent between
// businesses sharing one record store.
func seedID(kind, businessID, key string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(businessID))
	return fmt.Sprintf("nx:%s:autonomy-%08x-%s", kind, h.Sum32(), key)
}
