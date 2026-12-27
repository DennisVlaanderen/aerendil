package store

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

// TestReopenAfterCloseDoesNotBlockOnTheBoltLock guards the lifecycle of the
// raft.db BoltDB handle: newRaft opens it, so Store.Close must release it.
// bbolt takes an exclusive file lock on Open and waits while it is held, so
// if Close leaves the handle open a second Open on the same data dir hangs.
func TestReopenAfterCloseDoesNotBlockOnTheBoltLock(t *testing.T) {
	dataDir := t.TempDir()
	cfg := Config{
		NodeID:    "reopen-node",
		BindAddr:  "127.0.0.1:0",
		DataDir:   dataDir,
		Bootstrap: true,
	}

	first, err := Open(cfg)
	if err != nil {
		t.Fatalf("first Open: %v", err)
	}
	if err := first.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	// Reopen in the background so a leaked lock surfaces as a timeout rather
	// than hanging the whole test binary.
	done := make(chan error, 1)
	go func() {
		second, err := Open(cfg)
		if err == nil {
			_ = second.Close()
		}
		done <- err
	}()

	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("second Open after Close: %v", err)
		}
	case <-time.After(15 * time.Second):
		t.Fatal("second Open blocked on the raft.db lock: Store.Close did not release the BoltDB handle")
	}
}

func TestClusterStatusReportsTheSingleBootstrappedLeader(t *testing.T) {
	s := NewTestStore(t)

	status, err := s.ClusterStatus()
	if err != nil {
		t.Fatalf("ClusterStatus: %v", err)
	}
	if status.LeaderID != "test-node" {
		t.Fatalf("LeaderID = %q, want test-node", status.LeaderID)
	}
	if len(status.Nodes) != 1 {
		t.Fatalf("Nodes = %+v, want one node", status.Nodes)
	}
	node := status.Nodes[0]
	if node.ID != "test-node" || !node.Leader || node.Suffrage != "Voter" || node.Lag != nil {
		t.Fatalf("node = %+v, want the leading voter test-node without lag", node)
	}
	if status.LeaderAddress == "" || node.Address != status.LeaderAddress {
		t.Fatalf("leader address %q does not match node address %q", status.LeaderAddress, node.Address)
	}
	// The commit index can still be 0 right after the election, so only
	// check it never runs ahead of the log.
	if status.Term == 0 || status.LastLogIndex == 0 || status.CommitIndex > status.LastLogIndex {
		t.Fatalf("expected a term and a log after bootstrap, got %+v", status)
	}
}

func TestClusterStatusOnAnUnbootstrappedNodeHasNoLeader(t *testing.T) {
	s := newFollowerStore(t)

	status, err := s.ClusterStatus()
	if err != nil {
		t.Fatalf("ClusterStatus: %v", err)
	}
	if status.LeaderID != "" || status.LeaderAddress != "" || len(status.Nodes) != 0 {
		t.Fatalf("expected no leader and no configured nodes, got %+v", status)
	}
}

func TestOpenFailsOnAnUnusableDataDir(t *testing.T) {
	file := filepath.Join(t.TempDir(), "not-a-dir")
	if err := os.WriteFile(file, nil, 0o600); err != nil {
		t.Fatalf("write file: %v", err)
	}

	if _, err := Open(Config{NodeID: "n", BindAddr: "127.0.0.1:0", DataDir: file, Bootstrap: true}); err == nil {
		t.Fatal("expected Open to fail when the data dir is a file")
	}
}

func TestOpenFailsOnAnInvalidBindAddr(t *testing.T) {
	if _, err := Open(Config{NodeID: "n", BindAddr: "not-an-address", DataDir: t.TempDir(), Bootstrap: true}); err == nil {
		t.Fatal("expected Open to fail on an invalid bind address")
	}
}
