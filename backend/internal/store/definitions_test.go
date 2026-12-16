package store

import "testing"

func TestStoreDefinitionsHoldsOnlyDefinitionsInOrder(t *testing.T) {
	s := newTestStore(t)
	envB := seedEnvironment(t, s, "B")
	envA := seedEnvironment(t, s, "A")
	seedBetaSegment(t, s, envA, envB)
	for _, envID := range []string{envB, envA} {
		for _, key := range []string{"z", "a"} {
			if _, err := s.Flags().Set(stringFlag(envID, key, true)); err != nil {
				t.Fatalf("seed flag: %v", err)
			}
		}
	}

	d := s.Definitions()
	if list := s.Environments().List(); len(d.Environments) != 2 || d.Environments[0] != list[0] || d.Environments[1] != list[1] {
		t.Fatalf("expected environments in List order %+v, got %+v", list, d.Environments)
	}
	if len(d.Segments) != 2 {
		t.Fatalf("expected 2 segments, got %d", len(d.Segments))
	}
	if len(d.Flags) != 4 {
		t.Fatalf("expected 4 flags, got %d", len(d.Flags))
	}
	for i := 1; i < len(d.Flags); i++ {
		prev, cur := d.Flags[i-1], d.Flags[i]
		if flagMapKey(prev.EnvironmentID, prev.Key) > flagMapKey(cur.EnvironmentID, cur.Key) {
			t.Fatalf("flags not ordered by environment, then key: %s before %s", prev.Key, cur.Key)
		}
	}
}
