package api

import (
	"encoding/json"
	"net/http"
	"slices"
	"testing"

	"aerendil/backend/internal/auth"
)

func TestExportRequiresAdmin(t *testing.T) {
	mux := newTestMux(t)

	if rec := doJSON(t, mux, http.MethodGet, "/api/export", "", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without a token, got %d", rec.Code)
	}
	// Even a principal holding every grantable permission is not an Admin.
	rec := doJSON(t, mux, http.MethodGet, "/api/export", tokenFor(t, auth.AllPermissions...), nil)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for a non-admin, got %d", rec.Code)
	}
	assertErrorBody(t, rec, CodeAuthForbidden)
}

func TestExportReturnsVersionedDefinitionsOnly(t *testing.T) {
	mux := newTestMux(t)
	prod := seedEnvironmentForTest(t, "Production")
	staging := seedEnvironmentForTest(t, "Staging")
	for _, envID := range []string{prod, staging} {
		seedSegmentForTest(t, betaSegmentForTest(envID))
		if _, err := dataStore.Flags().Set(richFlagForTest(envID)); err != nil {
			t.Fatalf("seed flag: %v", err)
		}
	}
	token := adminToken(t) // also creates a user and the Admin group, which must not leak

	rec := doJSON(t, mux, http.MethodGet, "/api/export", token, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var top map[string]json.RawMessage
	if err := json.Unmarshal(rec.Body.Bytes(), &top); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	keys := make([]string, 0, len(top))
	for k := range top {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	if want := []string{"environments", "exportedAt", "flags", "formatVersion", "segments"}; !slices.Equal(keys, want) {
		t.Fatalf("expected top-level keys %v, got %v", want, keys)
	}

	var doc exportDocument
	if err := json.Unmarshal(rec.Body.Bytes(), &doc); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if doc.FormatVersion != exportFormatVersion || doc.ExportedAt == 0 {
		t.Fatalf("expected formatVersion %d and an exportedAt, got %d and %d", exportFormatVersion, doc.FormatVersion, doc.ExportedAt)
	}
	if len(doc.Environments) != 2 || len(doc.Segments) != 2 || len(doc.Flags) != 2 {
		t.Fatalf("expected 2 environments, segments and flags, got %d, %d and %d", len(doc.Environments), len(doc.Segments), len(doc.Flags))
	}
	for _, f := range doc.Flags {
		stored, _ := dataStore.Flags().Get(f.EnvironmentID, f.Key)
		if mustMarshal(t, f) != mustMarshal(t, stored) {
			t.Fatalf("exported flag differs from stored:\n got %s\nwant %s", mustMarshal(t, f), mustMarshal(t, stored))
		}
	}
	envIDs := []string{doc.Flags[0].EnvironmentID, doc.Flags[1].EnvironmentID}
	if !slices.Contains(envIDs, prod) || !slices.Contains(envIDs, staging) {
		t.Fatalf("expected a flag in each environment, got %v", envIDs)
	}
}

func mustMarshal(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return string(b)
}
