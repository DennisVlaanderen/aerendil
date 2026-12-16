package store

import (
	"maps"
	"slices"
)

// Definitions is every environment, segment and flag: what export and
// import carry (fqdp.md §6). It never holds users, groups, audit entries or
// application credentials.
type Definitions struct {
	Environments []Environment `json:"environments"`
	Segments     []Segment     `json:"segments"`
	Flags        []Flag        `json:"flags"`
}

// Definitions returns every environment (ordered as List orders them) and
// every segment and flag (by environment, then key). It reads them under one
// lock, so a flag never references a segment the copy lacks.
func (s *Store) Definitions() Definitions {
	f := s.fsm
	f.mu.RLock()
	defer f.mu.RUnlock()
	d := Definitions{
		Environments: f.listEnvironmentsLocked(),
		Segments:     make([]Segment, 0, len(f.segments)),
		Flags:        make([]Flag, 0, len(f.flags)),
	}
	// Map keys are "environmentID/key", so sorting them orders by both.
	for _, k := range slices.Sorted(maps.Keys(f.segments)) {
		d.Segments = append(d.Segments, f.segments[k])
	}
	for _, k := range slices.Sorted(maps.Keys(f.flags)) {
		d.Flags = append(d.Flags, f.flags[k])
	}
	return d
}
