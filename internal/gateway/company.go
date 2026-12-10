package gateway

// Autonomous company read surface: the owner observes rooms, crews and the
// reports their employees produced. These endpoints are reads only; the work
// itself is admitted through the canonical request pipeline by the company
// loop, never by an HTTP caller.

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/Nomssky/NEXUS/internal/company"
)

// WithCompany wires the autonomous company read model. A nil service makes
// the endpoints fail closed (503) instead of fabricating an office.
func WithCompany(svc *company.Service) ServerOption {
	return func(s *Server) { s.company = svc }
}

func (s *Server) handleCompanyOffice(w http.ResponseWriter, r *http.Request) {
	businessID := r.URL.Query().Get("business_id")
	if businessID == "" {
		s.writeError(w, r, http.StatusBadRequest, "VALIDATION", "business_id required")
		return
	}
	if _, stopped := s.requireBusinessWideMembership(w, r, businessID); stopped {
		return
	}
	if s.company == nil {
		s.writeError(w, r, http.StatusServiceUnavailable, "DEPENDENCY_FAILURE",
			"autonomous company is not configured")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(s.company.Office(businessID))
}

func (s *Server) handleCompanyReports(w http.ResponseWriter, r *http.Request) {
	businessID := r.URL.Query().Get("business_id")
	if businessID == "" {
		s.writeError(w, r, http.StatusBadRequest, "VALIDATION", "business_id required")
		return
	}
	if _, stopped := s.requireBusinessWideMembership(w, r, businessID); stopped {
		return
	}
	if s.company == nil {
		s.writeError(w, r, http.StatusServiceUnavailable, "DEPENDENCY_FAILURE",
			"autonomous company is not configured")
		return
	}
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil {
			limit = n
		}
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"reports": s.company.Reports(businessID, limit)})
}
