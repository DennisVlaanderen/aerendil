package store

import (
	"errors"
	"testing"

	"github.com/hashicorp/raft"
)

// newFollowerStore starts a Raft node that is never bootstrapped, so it stays
// a follower with no known leader and every write must be refused.
func newFollowerStore(t *testing.T) *Store {
	t.Helper()

	config := raft.DefaultConfig()
	config.LocalID = "follower"
	_, transport := raft.NewInmemTransport("")
	r, err := raft.NewRaft(config, newFSM(), raft.NewInmemStore(), raft.NewInmemStore(), raft.NewInmemSnapshotStore(), transport)
	if err != nil {
		t.Fatalf("start raft node: %v", err)
	}
	s := &Store{raft: r, fsm: newFSM()}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func TestWritesOnAFollowerReturnErrNotLeader(t *testing.T) {
	s := newFollowerStore(t)

	writes := map[string]func() error{
		"Flags.Set": func() error { _, err := s.Flags().Set(Flag{Key: "f", EnvironmentID: "e"}); return err },
		"Flags.SetMany": func() error {
			_, err := s.Flags().SetMany(Flag{Key: "f"}, []string{"e"})
			return err
		},
		"Flags.Delete":    func() error { return s.Flags().Delete("e", "f") },
		"Segments.Set":    func() error { _, err := s.Segments().Set(Segment{Key: "s", EnvironmentID: "e"}); return err },
		"Segments.Delete": func() error { return s.Segments().Delete("e", "s") },
		"Users.Set":       func() error { _, err := s.Users().Set(User{ID: "u", Username: "u"}); return err },
		"Users.Delete":    func() error { return s.Users().Delete("u") },
		"Groups.Set":      func() error { _, err := s.Groups().Set(Group{ID: "g", Name: "g"}); return err },
		"Groups.Delete":   func() error { return s.Groups().Delete("g") },
		"Audits.Append":   func() error { _, err := s.Audits().Append(AuditEntry{}); return err },
		"Environments.Set": func() error {
			_, err := s.Environments().Set(Environment{ID: "e", Name: "e"})
			return err
		},
		"Environments.Delete": func() error { return s.Environments().Delete("e") },
		"ApplicationCredentials.Set": func() error {
			_, err := s.ApplicationCredentials().Set(ApplicationCredential{ID: "c", Name: "c"})
			return err
		},
		"ApplicationCredentials.Delete": func() error { return s.ApplicationCredentials().Delete("c") },
	}

	for name, write := range writes {
		t.Run(name, func(t *testing.T) {
			if err := write(); !errors.Is(err, ErrNotLeader) {
				t.Fatalf("err = %v, want ErrNotLeader", err)
			}
		})
	}
}
