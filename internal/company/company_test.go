package company

import (
	"testing"
	"time"

	"github.com/Nomssky/NEXUS/internal/agentexec"
	"github.com/Nomssky/NEXUS/internal/foundation/identity"
	"github.com/Nomssky/NEXUS/internal/foundation/store"
	"github.com/Nomssky/NEXUS/internal/foundation/tool"
)

type mockWork struct {
	submitted int
}

func (m *mockWork) Submit(_, _, _, _, _ string) (string, error) {
	m.submitted++
	return "exec-" + string(rune('0'+m.submitted)), nil
}
func (*mockWork) Lookup(string) (WorkResult, bool) {
	return WorkResult{Done: true, Status: "completed", Summary: "done"}, true
}

func TestSeedAndOffice(t *testing.T) {
	st := store.NewMemStore()
	orgs := identity.NewRegistry("nx:test:nexus")
	owner, err := orgs.CreateIdentity(identity.Identity{
		ID: "nx:human:owner", DisplayName: "Owner",
		Type: identity.TypeHuman, Status: identity.StatusActive,
		CreatedAt: time.Unix(1, 0).UTC(),
	}, "test")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := orgs.CreateBusiness(identity.Business{
		EntityID: "biz-1", Name: "Biz", Status: identity.BusinessActive,
		OwnerIdentityID: owner.ID, CreatedAt: time.Unix(1, 0).UTC(),
	}, "test"); err != nil {
		t.Fatal(err)
	}

	agents := agentexec.NewRegistry("nx:test:nexus", orgs, tool.NewToolRegistry())
	now := time.Unix(100, 0).UTC()
	svc := New(Options{
		BusinessID: "biz-1", Enabled: true, Tick: time.Second,
		Work: &mockWork{}, Orgs: orgs, Agents: agents, Store: st, Now: func() time.Time { return now },
	})
	svc.tick()

	office := svc.Office("biz-1")
	if len(office.Rooms) != 4 {
		t.Fatalf("rooms=%d, want 4", len(office.Rooms))
	}
	if len(agents.List("biz-1", "")) != 4 {
		t.Fatalf("employees=%d, want 4", len(agents.List("biz-1", "")))
	}
	if len(svc.goals) != 4 {
		t.Fatalf("goals=%d, want 4", len(svc.goals))
	}

	// A second seed pass must reuse the starter records and goals.
	svc.tick()
	if len(agents.List("biz-1", "")) != 4 {
		t.Fatalf("second seed duplicated employees")
	}
	if len(svc.goals) != 4 {
		t.Fatalf("second seed duplicated goals")
	}
}

func TestCompletionBecomesDurableReport(t *testing.T) {
	st := store.NewMemStore()
	orgs := identity.NewRegistry("nx:test:nexus")
	owner, err := orgs.CreateIdentity(identity.Identity{
		ID: "nx:human:owner", DisplayName: "Owner",
		Type: identity.TypeHuman, Status: identity.StatusActive,
		CreatedAt: time.Unix(1, 0).UTC(),
	}, "test")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := orgs.CreateBusiness(identity.Business{
		EntityID: "biz-1", Name: "Biz", Status: identity.BusinessActive,
		OwnerIdentityID: owner.ID, CreatedAt: time.Unix(1, 0).UTC(),
	}, "test"); err != nil {
		t.Fatal(err)
	}
	agents := agentexec.NewRegistry("nx:test:nexus", orgs, tool.NewToolRegistry())
	now := time.Unix(100, 0).UTC()
	svc := New(Options{
		BusinessID: "biz-1", Enabled: true, Tick: time.Second,
		Work: &mockWork{}, Orgs: orgs, Agents: agents, Store: st,
		Now: func() time.Time { return now },
	})

	svc.tick() // seed + dispatch
	if got := svc.Office("biz-1").ActiveRuns; got != 4 {
		t.Fatalf("active=%d, want 4", got)
	}
	svc.tick() // collect terminal results
	if got := len(svc.Reports("biz-1", 10)); got != 4 {
		t.Fatalf("reports=%d, want 4", got)
	}
	records, err := st.List(store.Filter{Type: store.RecordTypeReport, BusinessID: "biz-1"})
	if err != nil {
		t.Fatal(err)
	}
	if len(records) != 4 {
		t.Fatalf("durable reports=%d, want 4", len(records))
	}

	// A restart hydrates goals and reports instead of re-seeding.
	restarted := New(Options{
		BusinessID: "biz-1", Enabled: true, Tick: time.Second,
		Work: &mockWork{}, Orgs: orgs, Agents: agents, Store: st,
		Now: func() time.Time { return now },
	})
	if !restarted.seeded {
		t.Fatal("restarted service did not load its goals")
	}
	if got := len(restarted.Office("biz-1").Rooms); got != 4 {
		t.Fatalf("restarted rooms=%d, want 4", got)
	}
	if got := len(restarted.Reports("biz-1", 10)); got != 4 {
		t.Fatalf("restarted reports=%d, want 4", got)
	}
}
