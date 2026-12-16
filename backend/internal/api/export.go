package api

import (
	"net/http"
	"time"

	"aerendil/backend/internal/store"
)

// exportFormatVersion versions the export document as a whole, apart from
// each definition's own schemaVersion. Import refuses any other version.
const exportFormatVersion = 1

// exportDocument is GET /api/export's body: every environment, segment and
// flag in the fqdp.md §6 JSON form, and nothing about users or credentials.
type exportDocument struct {
	FormatVersion int   `json:"formatVersion"`
	ExportedAt    int64 `json:"exportedAt"`
	store.Definitions
}

// Admin-only: the export spans every environment, and only Admins have
// access to all of them.
func registerExportRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/export", requireAdmin(handleErrors(exportGetHandler)))
}

func exportGetHandler(w http.ResponseWriter, _ *http.Request) error {
	return ok(w, exportDocument{
		FormatVersion: exportFormatVersion,
		ExportedAt:    time.Now().Unix(),
		Definitions:   dataStore.Definitions(),
	})
}
