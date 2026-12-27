package main

import (
	"net/http"
	"testing"
	"time"

	"aerendil/backend/internal/store"
)

func TestIsProductionEnvironment(t *testing.T) {
	cases := []struct {
		value string
		want  bool
	}{
		{"production", true},
		{"Production", true},
		{"", false},
		{"development", false},
	}

	for _, tc := range cases {
		t.Run(tc.value, func(t *testing.T) {
			t.Setenv("AERENDIL_ENV", tc.value)
			if got := isProductionEnvironment(); got != tc.want {
				t.Fatalf("isProductionEnvironment() with AERENDIL_ENV=%q = %v, want %v", tc.value, got, tc.want)
			}
		})
	}
}

func TestAdminConfigFromEnvironmentUsesConfiguredCredentials(t *testing.T) {
	t.Setenv("AERENDIL_ENV", "")
	t.Setenv("AERENDIL_ADMIN_USERNAME", "root")
	t.Setenv("AERENDIL_ADMIN_PASSWORD", "hunter22")

	cfg := adminConfigFromEnvironment()
	if cfg.Username != "root" || cfg.Password != "hunter22" {
		t.Fatalf("expected configured admin credentials, got %+v", cfg)
	}
}

func TestAdminConfigFromEnvironmentFallsBackInDevelopment(t *testing.T) {
	t.Setenv("AERENDIL_ENV", "")
	t.Setenv("AERENDIL_ADMIN_USERNAME", "")
	t.Setenv("AERENDIL_ADMIN_PASSWORD", "")

	cfg := adminConfigFromEnvironment()
	if cfg.Username != "admin" || cfg.Password != "admin123" {
		t.Fatalf("expected default insecure admin credentials, got %+v", cfg)
	}
}

func TestNewAPIServerTimeouts(t *testing.T) {
	srv := newAPIServer(http.NewServeMux())
	if srv.ReadHeaderTimeout != 5*time.Second {
		t.Fatalf("ReadHeaderTimeout = %v, want 5s", srv.ReadHeaderTimeout)
	}
	if srv.ReadTimeout != 10*time.Second {
		t.Fatalf("ReadTimeout = %v, want 10s", srv.ReadTimeout)
	}
	if srv.WriteTimeout != 10*time.Second {
		t.Fatalf("WriteTimeout = %v, want 10s", srv.WriteTimeout)
	}
	if srv.IdleTimeout != 120*time.Second {
		t.Fatalf("IdleTimeout = %v, want 120s", srv.IdleTimeout)
	}
}

func TestStoreConfigFromEnvironmentDefaults(t *testing.T) {
	for _, key := range []string{"AERENDIL_RAFT_NODE_ID", "AERENDIL_RAFT_BIND_ADDR", "AERENDIL_RAFT_DATA_DIR", "AERENDIL_RAFT_BOOTSTRAP"} {
		t.Setenv(key, "  ")
	}

	want := store.Config{NodeID: "node1", BindAddr: "127.0.0.1:9100", DataDir: "./data", Bootstrap: true}
	if got := storeConfigFromEnvironment(); got != want {
		t.Fatalf("storeConfigFromEnvironment() = %+v, want %+v", got, want)
	}
}

func TestStoreConfigFromEnvironmentUsesTrimmedOverrides(t *testing.T) {
	t.Setenv("AERENDIL_RAFT_NODE_ID", " node2 ")
	t.Setenv("AERENDIL_RAFT_BIND_ADDR", "10.0.0.2:9100")
	t.Setenv("AERENDIL_RAFT_DATA_DIR", "/var/lib/aerendil")
	t.Setenv("AERENDIL_RAFT_BOOTSTRAP", "false")

	want := store.Config{NodeID: "node2", BindAddr: "10.0.0.2:9100", DataDir: "/var/lib/aerendil", Bootstrap: false}
	if got := storeConfigFromEnvironment(); got != want {
		t.Fatalf("storeConfigFromEnvironment() = %+v, want %+v", got, want)
	}
}

func TestFQDPConnLimitFromEnvironmentDefaults(t *testing.T) {
	t.Setenv("AERENDIL_FQDP_CONN_LIMIT", "")
	t.Setenv("AERENDIL_FQDP_CONN_WINDOW", "")

	limit, window := fqdpConnLimitFromEnvironment()
	if limit != 20 || window != time.Minute {
		t.Fatalf("got %d per %v, want 20 per 1m", limit, window)
	}
}

func TestFQDPConnLimitFromEnvironmentUsesOverrides(t *testing.T) {
	t.Setenv("AERENDIL_FQDP_CONN_LIMIT", " 5 ")
	t.Setenv("AERENDIL_FQDP_CONN_WINDOW", "30s")

	limit, window := fqdpConnLimitFromEnvironment()
	if limit != 5 || window != 30*time.Second {
		t.Fatalf("got %d per %v, want 5 per 30s", limit, window)
	}
}
