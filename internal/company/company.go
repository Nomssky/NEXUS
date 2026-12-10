// Package company runs the autonomous company loop: divisions own goals,
// employees own goals, and each completed goal cycle becomes a durable report.
//
// The loop is deliberately small. It does not plan, decide or execute work
// itself — it submits the goal's objective through the canonical request
// pipeline (the same engine, governance and intelligence runtime every other
// surface uses) and records the terminal outcome. Autonomy therefore inherits
// the authority, approval and cancellation semantics of the rest of NEXUS.
package company

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/Nomssky/NEXUS/internal/agentexec"
	"github.com/Nomssky/NEXUS/internal/foundation/identity"
	"github.com/Nomssky/NEXUS/internal/foundation/logging"
	"github.com/Nomssky/NEXUS/internal/foundation/store"
)

const (
	schemaVersion = "1.0.0"
	// staleAfter bounds an in-memory active run whose execution state
	// disappeared without a terminal response. It becomes an honest failed
	// report instead of blocking the goal forever.
	staleAfter = 15 * time.Minute
	// maxReports bounds the in-memory report view. The store remains the
	// source of truth and keeps the full history.
	maxReports = 500
)

// Goal is one recurring division objective. It carries no authority: the
// employee and division are resolved from the registry at dispatch time.
type Goal struct {
	SchemaVersion  string     `json:"schema_version"`
	ID             string     `json:"id"`
	BusinessID     string     `json:"business_id"`
	DivisionID     string     `json:"division_id"`
	AgentID        string     `json:"agent_id"`
	Title          string     `json:"title"`
	Instruction    string     `json:"instruction"`
	CadenceSeconds int        `json:"cadence_seconds"`
	Order          int        `json:"order,omitempty"`
	LastRunAt      *time.Time `json:"last_run_at,omitempty"`
}

// Report is the durable record of one completed goal cycle. Summary and Error
// are exactly what the runtime reported; the loop never rewrites an outcome.
type Report struct {
	SchemaVersion string    `json:"schema_version"`
	ID            string    `json:"id"`
	BusinessID    string    `json:"business_id"`
	DivisionID    string    `json:"division_id"`
	DivisionName  string    `json:"division_name"`
	AgentID       string    `json:"agent_id"`
	AgentName     string    `json:"agent_name"`
	AgentRole     string    `json:"agent_role,omitempty"`
	GoalID        string    `json:"goal_id"`
	GoalTitle     string    `json:"goal_title"`
	ExecutionID   string    `json:"execution_id"`
	Objective     string    `json:"objective"`
	Status        string    `json:"status"`
	Summary       string    `json:"summary,omitempty"`
	Error         string    `json:"error,omitempty"`
	StartedAt     time.Time `json:"started_at"`
	CompletedAt   time.Time `json:"completed_at"`
	DurationMS    int64     `json:"duration_ms"`
}

// Work is the narrow seam between the company loop and the execution
// pipeline. It exists so scheduling, persistence and reporting are testable
// without a running engine.
type Work interface {
	Submit(businessID, divisionID, actorID, agentID, objective string) (string, error)
	Lookup(executionID string) (WorkResult, bool)
}

// WorkResult is the terminal view of one execution. Done is false while the
// execution is still admitted.
type WorkResult struct {
	Done     bool
	Status   string
	Summary  string
	Error    string
	Duration time.Duration
}

// Options wires the company loop. Only Work is required to dispatch; nil
// registries make seeding a no-op.
type Options struct {
	BusinessID string
	Enabled    bool
	Tick       time.Duration
	Work       Work
	Orgs       *identity.Registry
	Agents     *agentexec.Registry
	Store      store.Store
	Logger     *logging.Logger
	Now        func() time.Time
}

// Service owns the company state and the autonomous cycle.
type Service struct {
	businessID string
	enabled    bool
	interval   time.Duration
	work       Work
	orgs       *identity.Registry
	agents     *agentexec.Registry
	store      store.Store
	log        *logging.Logger
	now        func() time.Time

	mu      sync.Mutex
	started bool
	seeded  bool
	cancel  context.CancelFunc
	wg      sync.WaitGroup

	goals   map[string]*Goal
	reports []Report
	active  map[string]activeRun
}

type activeRun struct {
	report Report
	goalID string
}

// New loads the durable goals and reports for one business. A corrupt record
// is reported through the logger and skipped: reports are a view of work, not
// the authoritative execution state.
func New(opts Options) *Service {
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	tick := opts.Tick
	if tick <= 0 {
		tick = 15 * time.Second
	}
	s := &Service{
		businessID: opts.BusinessID,
		enabled:    opts.Enabled,
		interval:   tick,
		work:       opts.Work,
		orgs:       opts.Orgs,
		agents:     opts.Agents,
		store:      opts.Store,
		log:        opts.Logger,
		now:        now,
		goals:      map[string]*Goal{},
		active:     map[string]activeRun{},
	}
	s.load()
	return s
}

func (s *Service) load() {
	if s.store == nil {
		return
	}
	goalRecords, err := s.store.List(store.Filter{
		Type: store.RecordTypeGoal, BusinessID: s.businessID,
	})
	if err != nil {
		s.logError("autonomy: load goals failed", err)
	} else {
		// Any stored goal means this company was seeded before. A corrupt
		// record must not make the loop re-seed and collide with its ids.
		s.seeded = len(goalRecords) > 0
		for _, rec := range goalRecords {
			var g Goal
			if err := json.Unmarshal(rec.Data, &g); err != nil {
				s.logError("autonomy: skip corrupt goal "+rec.ID, err)
				continue
			}
			if g.ID == "" || g.BusinessID != s.businessID {
				continue
			}
			s.goals[g.ID] = &g
		}
	}
	reportRecords, err := s.store.List(store.Filter{
		Type: store.RecordTypeReport, BusinessID: s.businessID,
	})
	if err != nil {
		s.logError("autonomy: load reports failed", err)
		return
	}
	for _, rec := range reportRecords {
		var r Report
		if err := json.Unmarshal(rec.Data, &r); err != nil {
			s.logError("autonomy: skip corrupt report "+rec.ID, err)
			continue
		}
		if r.ID == "" || r.BusinessID != s.businessID {
			continue
		}
		s.reports = append(s.reports, r)
	}
	sort.Slice(s.reports, func(i, j int) bool {
		return s.reports[i].CompletedAt.After(s.reports[j].CompletedAt)
	})
	if len(s.reports) > maxReports {
		s.reports = s.reports[:maxReports]
	}
}

// Start launches the autonomous cycle. It is a no-op when autonomy is
// disabled. Seeding is retried on every tick until the bootstrap business
// exists, so boot ordering never silently disables the company.
func (s *Service) Start(ctx context.Context) {
	if s == nil || !s.enabled || s.work == nil {
		return
	}
	s.mu.Lock()
	if s.started {
		s.mu.Unlock()
		return
	}
	s.started = true
	runCtx, cancel := context.WithCancel(ctx)
	s.cancel = cancel
	s.mu.Unlock()

	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		s.tick()
		ticker := time.NewTicker(s.interval)
		defer ticker.Stop()
		for {
			select {
			case <-runCtx.Done():
				return
			case <-ticker.C:
				s.tick()
			}
		}
	}()
}

// Stop halts the cycle and waits for the ticker goroutine to exit.
func (s *Service) Stop() {
	if s == nil {
		return
	}
	s.mu.Lock()
	cancel := s.cancel
	s.cancel = nil
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	s.wg.Wait()
}

func (s *Service) tick() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.seeded {
		if err := s.seedLocked(); err != nil {
			s.logError("autonomy: seeding failed", err)
			return
		}
	}

	now := s.now()
	if s.work == nil {
		return
	}
	for id, run := range s.active {
		result, ok := s.work.Lookup(id)
		if !ok {
			if now.Sub(run.report.StartedAt) > staleAfter {
				s.finishLocked(id, WorkResult{
					Done: true, Status: "failed",
					Error: "execution state is no longer available",
				}, now)
			}
			continue
		}
		if result.Done {
			s.finishLocked(id, result, now)
		}
	}

	for _, goal := range s.goals {
		if s.hasActiveLocked(goal.ID) {
			continue
		}
		if goal.LastRunAt != nil && now.Sub(*goal.LastRunAt) < s.cadence(goal) {
			continue
		}
		division, ok := s.orgs.GetDivision(goal.DivisionID)
		if !ok || division.Status != identity.DivisionActive {
			continue
		}
		employee, ok := s.agents.Get(goal.AgentID)
		if !ok || employee.Status != agentexec.AgentActive {
			continue
		}
		objective := strings.TrimSpace(goal.Instruction)
		execID, err := s.work.Submit(s.businessID, goal.DivisionID, division.OwnerIdentityID, goal.AgentID, objective)
		if err != nil {
			s.logError("autonomy: dispatch goal "+goal.ID, err)
			continue
		}
		s.active[execID] = activeRun{
			goalID: goal.ID,
			report: Report{
				SchemaVersion: schemaVersion,
				ID:            "report-" + execID,
				BusinessID:    s.businessID,
				DivisionID:    goal.DivisionID,
				DivisionName:  division.Name,
				AgentID:       employee.ID,
				AgentName:     employee.Name,
				AgentRole:     employee.Parameters["role"],
				GoalID:        goal.ID,
				GoalTitle:     goal.Title,
				ExecutionID:   execID,
				Objective:     objective,
				StartedAt:     now,
			},
		}
	}
}

func (s *Service) finishLocked(execID string, result WorkResult, now time.Time) {
	run, ok := s.active[execID]
	if !ok {
		return
	}
	report := run.report
	report.Status = result.Status
	report.Summary = result.Summary
	report.Error = result.Error
	report.CompletedAt = now
	report.DurationMS = result.Duration.Milliseconds()
	if report.DurationMS <= 0 {
		report.DurationMS = now.Sub(report.StartedAt).Milliseconds()
	}
	delete(s.active, execID)

	s.reports = append([]Report{report}, s.reports...)
	if len(s.reports) > maxReports {
		s.reports = s.reports[:maxReports]
	}
	s.persistReport(report)

	if goal, ok := s.goals[run.goalID]; ok {
		at := now
		goal.LastRunAt = &at
		s.persistGoal(goal)
	}
}

func (s *Service) hasActiveLocked(goalID string) bool {
	for _, run := range s.active {
		if run.goalID == goalID {
			return true
		}
	}
	return false
}

func (s *Service) cadence(goal *Goal) time.Duration {
	seconds := goal.CadenceSeconds
	if seconds < 10 {
		seconds = 120
	}
	return time.Duration(seconds) * time.Second
}

func (s *Service) persistGoal(goal *Goal) {
	if s.store == nil || goal == nil {
		return
	}
	data, err := json.Marshal(goal)
	if err != nil {
		s.logError("autonomy: marshal goal "+goal.ID, err)
		return
	}
	rec := &store.Record{
		ID: goal.ID, Type: store.RecordTypeGoal, Status: store.RecordStatusActive,
		BusinessID: goal.BusinessID, DivisionID: goal.DivisionID, Data: data,
	}
	if current, err := s.store.Get(goal.ID); err == nil && current != nil {
		rec.Version = current.Version
	}
	if err := s.store.Put(rec); err != nil {
		s.logError("autonomy: persist goal "+goal.ID, err)
	}
}

func (s *Service) persistReport(report Report) {
	if s.store == nil {
		return
	}
	data, err := json.Marshal(report)
	if err != nil {
		s.logError("autonomy: marshal report "+report.ID, err)
		return
	}
	rec := &store.Record{
		ID: report.ID, Type: store.RecordTypeReport, Status: store.RecordStatusActive,
		BusinessID: report.BusinessID, DivisionID: report.DivisionID,
		CorrelationID: report.ExecutionID, Data: data,
	}
	// Reports are append-only: an execution produces exactly one report.
	if current, err := s.store.Get(report.ID); err == nil && current != nil {
		return
	}
	if err := s.store.Put(rec); err != nil {
		s.logError("autonomy: persist report "+report.ID, err)
	}
}

// Reports returns the newest reports for a business, capped at limit.
func (s *Service) Reports(businessID string, limit int) []Report {
	if s == nil || businessID != s.businessID {
		return []Report{}
	}
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if limit > len(s.reports) {
		limit = len(s.reports)
	}
	out := make([]Report, limit)
	copy(out, s.reports[:limit])
	return out
}

// Office is the read model the owner sees: rooms, crews, current work and the
// latest report per room.
type Office struct {
	BusinessID   string    `json:"business_id"`
	Autonomy     Autonomy  `json:"autonomy"`
	GeneratedAt  time.Time `json:"generated_at"`
	Rooms        []Room    `json:"rooms"`
	ActiveRuns   int       `json:"active_runs"`
	ReportsToday int       `json:"reports_today"`
}

type Autonomy struct {
	Enabled     bool `json:"enabled"`
	TickSeconds int  `json:"tick_seconds"`
}

type Room struct {
	DivisionID string     `json:"division_id"`
	Name       string     `json:"name"`
	Status     string     `json:"status"`
	Goal       GoalView   `json:"goal"`
	Employees  []Employee `json:"employees"`
	Stats      RoomStats  `json:"stats"`
	LastReport *Report    `json:"last_report,omitempty"`
}

type GoalView struct {
	ID             string     `json:"id"`
	Title          string     `json:"title"`
	Instruction    string     `json:"instruction"`
	CadenceSeconds int        `json:"cadence_seconds"`
	LastRunAt      *time.Time `json:"last_run_at,omitempty"`
	NextRunAt      time.Time  `json:"next_run_at"`
}

type Employee struct {
	ID           string       `json:"id"`
	Name         string       `json:"name"`
	Role         string       `json:"role,omitempty"`
	Status       string       `json:"status"`
	Capabilities []string     `json:"capabilities,omitempty"`
	CurrentTask  *CurrentTask `json:"current_task,omitempty"`
	LastReportAt *time.Time   `json:"last_report_at,omitempty"`
}

type CurrentTask struct {
	ExecutionID string    `json:"execution_id"`
	Objective   string    `json:"objective"`
	StartedAt   time.Time `json:"started_at"`
}

type RoomStats struct {
	CompletedToday int        `json:"completed_today"`
	FailedToday    int        `json:"failed_today"`
	LastReportAt   *time.Time `json:"last_report_at,omitempty"`
}

// Office builds the consistent snapshot the UI polls. All state is copied
// under the lock; no caller sees a half-updated report list.
func (s *Service) Office(businessID string) Office {
	out := Office{
		BusinessID: businessID,
		Autonomy: Autonomy{
			Enabled:     s != nil && s.enabled,
			TickSeconds: 0,
		},
		GeneratedAt: s.nowUTC(),
		Rooms:       []Room{},
	}
	if s == nil || businessID != s.businessID || s.orgs == nil || s.agents == nil {
		return out
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	out.Autonomy.TickSeconds = int(s.interval.Seconds())
	out.ActiveRuns = len(s.active)

	now := s.now()
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())

	latestByDivision := map[string]*Report{}
	statsByDivision := map[string]*RoomStats{}
	lastAgentReport := map[string]time.Time{}
	for i := range s.reports {
		report := &s.reports[i]
		if _, ok := latestByDivision[report.DivisionID]; !ok {
			latestByDivision[report.DivisionID] = report
		}
		if at, ok := lastAgentReport[report.AgentID]; !ok || report.CompletedAt.After(at) {
			lastAgentReport[report.AgentID] = report.CompletedAt
		}
		if !report.CompletedAt.Before(dayStart) {
			out.ReportsToday++
			stats := statsByDivision[report.DivisionID]
			if stats == nil {
				stats = &RoomStats{}
				statsByDivision[report.DivisionID] = stats
			}
			if report.Status == "completed" {
				stats.CompletedToday++
			} else {
				stats.FailedToday++
			}
		}
	}

	goals := make([]*Goal, 0, len(s.goals))
	for _, goal := range s.goals {
		goals = append(goals, goal)
	}
	sort.Slice(goals, func(i, j int) bool {
		if goals[i].Order != goals[j].Order {
			return goals[i].Order < goals[j].Order
		}
		return goals[i].Title < goals[j].Title
	})

	for _, goal := range goals {
		division, ok := s.orgs.GetDivision(goal.DivisionID)
		if !ok {
			continue
		}
		room := Room{
			DivisionID: division.EntityID,
			Name:       division.Name,
			Status:     string(division.Status),
			Goal: GoalView{
				ID:             goal.ID,
				Title:          goal.Title,
				Instruction:    goal.Instruction,
				CadenceSeconds: goal.CadenceSeconds,
				LastRunAt:      goal.LastRunAt,
				NextRunAt:      now.Add(s.cadence(goal)),
			},
			Employees: []Employee{},
		}
		if goal.LastRunAt != nil {
			room.Goal.NextRunAt = goal.LastRunAt.Add(s.cadence(goal))
		}

		working := map[string]activeRun{}
		for _, run := range s.active {
			if run.report.DivisionID == division.EntityID {
				working[run.report.AgentID] = run
			}
		}
		for _, employee := range s.agents.List(s.businessID, division.EntityID) {
			view := Employee{
				ID:           employee.ID,
				Name:         employee.Name,
				Role:         employee.Parameters["role"],
				Status:       string(employee.Status),
				Capabilities: append([]string(nil), employee.Capabilities...),
			}
			if employee.Status == agentexec.AgentActive {
				view.Status = "idle"
			}
			if run, ok := working[employee.ID]; ok {
				view.Status = "working"
				view.CurrentTask = &CurrentTask{
					ExecutionID: run.report.ExecutionID,
					Objective:   run.report.Objective,
					StartedAt:   run.report.StartedAt,
				}
			}
			if at, ok := lastAgentReport[employee.ID]; ok {
				view.LastReportAt = &at
			}
			room.Employees = append(room.Employees, view)
		}
		if stats := statsByDivision[division.EntityID]; stats != nil {
			room.Stats = *stats
		}
		if report := latestByDivision[division.EntityID]; report != nil {
			copied := *report
			room.LastReport = &copied
			at := report.CompletedAt
			room.Stats.LastReportAt = &at
		}
		out.Rooms = append(out.Rooms, room)
	}
	return out
}

func (s *Service) nowUTC() time.Time {
	if s == nil {
		return time.Now().UTC()
	}
	return s.now().UTC()
}

func (s *Service) logError(message string, err error) {
	if s == nil || s.log == nil {
		return
	}
	s.log.Error(message, logging.Fields{Context: map[string]any{"err": err.Error()}})
}

func (s *Service) logWarn(message string) {
	if s == nil || s.log == nil {
		return
	}
	s.log.Warn(message, logging.Fields{})
}
