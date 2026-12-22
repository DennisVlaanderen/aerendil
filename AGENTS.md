# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project overview

Aerendil is a distributed feature flagging toolkit. It is a work in progress, not
yet a working product. See [README.md](./README.md) for the project's goals,
and [docs/fqdp.md](./docs/fqdp.md) for the custom binary protocol over TCP
(FQDP) it implements alongside its HTTP API.

The repo has three main parts:

- `backend/` — Go server (`cmd/server`), Raft-based distributed store
  (`internal/store`), the FQDP protocol server (`internal/fqdp`), the HTTP API
  (`internal/api`), and auth (`internal/auth`).
- `ui/` — SvelteKit admin webapp (TypeScript, Tailwind, pnpm).
- `proxy/` — nginx config used to front the backend/UI.

## Build, test, and lint

Go backend (run from the repo root, module is `aerendil`):

```sh
go build -v ./...
go test -v ./...
go test -v ./backend/internal/store/...   # single package
go test -v -run TestName ./backend/internal/auth/...  # single test
```

UI (run from `ui/`):

```sh
pnpm install
pnpm run build
pnpm run check   # svelte-kit sync + svelte-check (types)
pnpm run lint    # prettier --check + eslint
pnpm run format  # prettier --write
pnpm test        # vitest --run, includes Playwright browser-mode tests
pnpm run test:coverage   # same, plus v8 coverage in ui/coverage/ (lcov, uploaded to Codecov by CI)
pnpm run test:unit -- path/to/file.spec.ts   # single test file, watch mode
```

CI mirrors these exactly and is path-filtered per side —
[.github/workflows/go.yml](./.github/workflows/go.yml) (build/test with
`-race`, `go vet` + golangci-lint, `govulncheck`) only triggers on
`backend/**`, [.github/workflows/node.js.yml](./.github/workflows/node.js.yml)
(`pnpm run check`/`lint`/build/test) only on `ui/**`. **Only run the suite
for the side you actually touched** unless the change is cross-cutting.
[.github/workflows/cla.yml](./.github/workflows/cla.yml) posts a `CLA`
status on every PR: outside contributors sign [CLA.md](./CLA.md) by
commenting on the PR (see [CONTRIBUTING.md](./CONTRIBUTING.md)), and their
signatures are recorded on the `cla-signatures` branch, which must not be
deleted. Two more workflows scan the whole repo instead of being path-filtered:
[.github/workflows/codeql.yml](./.github/workflows/codeql.yml) (CodeQL, on
every PR plus weekly) and
[.github/workflows/docker.yml](./.github/workflows/docker.yml) (build-
validates both Dockerfiles + Trivy scan — this is what would have caught a
`backend/Dockerfile` Go version drifting behind `go.mod`).

Full local stack: `docker-compose.yml` at the repo root (backend + UI + nginx
proxy). Backend env vars are documented in
[.env.example](./.env.example) (Raft node identity/storage, JWT secret,
bootstrap admin credentials) — copy to `.env` only to override the
docker-compose defaults; never commit real secrets.

## Backend architecture (`backend/internal/`)

`main.go` wires three independent pieces together and does not otherwise
contain logic: it opens the `store.Store`, starts the FQDP TCP listener in a
goroutine, and starts the HTTP API — all sharing the same underlying flag
store.

- **`store/`** — the Raft-replicated data layer, built directly on
  `hashicorp/raft`:
  - `cluster.go` (`newRaft`) sets up a Raft node backed by BoltDB
    (`raft-boltdb`) for the log/stable store and a file snapshot store. On
    first run with `Bootstrap: true` it bootstraps a single-member cluster;
    on restart it rejoins existing on-disk state instead of re-bootstrapping.
  - `fsm.go` is the Raft FSM: one `command{Op, Entity, Flag, User, Group,
    AuditEntry, Environment}` envelope dispatched by `Entity`, backing one
    in-memory map per entity (`flags`, `users`, `groups`, `auditEntries`,
    `environments`), all guarded by a single `sync.RWMutex`. A single
    composite `snapshotDoc` covers every entity for Raft snapshot/restore.
    There is deliberately no separate embedded DB for application data —
    Raft's replicated log plus FSM snapshot/restore is the durability
    mechanism. Project stance (pre-v1, no real deployments to migrate):
    schema-breaking changes to this command/snapshot format require wiping
    the Raft data dir on upgrade rather than migrating it — see the comment
    on `command` in `fsm.go`.
  - `store.go` (`Store`) is the public API: `Get`/`List` read the FSM
    directly; `Set`/`Delete` only succeed when the local node is Raft leader
    (they encode a `command` and call `raft.Apply`) — with today's
    single-node bootstrap that's always true, but multi-node behavior
    depends on this. Entity-specific operations are grouped into
    repositories — `Store.Flags()`, `Store.Users()`, `Store.Groups()`,
    `Store.Audits()`, `Store.Environments()` — rather than living directly
    on `Store`.
  - `flag.go` defines `Flag`, the `docs/fqdp.md` §6.1 flag definition
    (type, variations, rules, rollouts, fallthrough), and `segment.go`
    `Segment` (§6.2). The FSM refuses a flag whose `inSegment` names a
    segment its environment lacks, and a segment delete while a flag still
    references it, so neither depends on an API pre-check; `environment.go`
    defines `Environment{ID, Name, Order, Version}` (the deployment targets
    flags/permissions will be scoped to). `Version` on every entity (a
    flag's `Revision`) is set from the Raft log index on apply, not a
    separately tracked counter.

- **`api/`** — `net/http` (stdlib `ServeMux` with Go 1.22+ method patterns,
  e.g. `"GET /api/flags"`), no framework. `RegisterRoutes` wires routes for
  flags, segments, auth, users, groups, audits, environments, and application
  credentials, plus read-only Raft status at `GET /api/cluster/status` (plus the unauthenticated `POST /api/oauth/token` OAuth2
  client-credentials endpoint those credentials authenticate against) —
  check `api.go` directly for the exact list rather than assuming it here,
  since it grows over time. Every mutating route follows the same
  `requirePermission(perm, withAudit(cfg, handler))` nesting (order matters
  — `withAudit` needs the principal `requirePermission` already attached to
  the request context). `middleware.go`'s `requirePermission` wraps a
  handler with bearer-token parsing plus a single permission-string check
  via the `auth` package. Route handlers currently do minimal validation —
  check the relevant `api/*.go` file directly rather than assuming REST
  conventions beyond what's there. The exception is flag and segment
  definitions: they travel as the `docs/fqdp.md` §6 JSON, and
  `definitions.go` validates them on write by running `eval.Validate` /
  `eval.ValidateSegment` (mapping each `eval.Err*` reason to its own 400
  code) plus the §2.2 patterns and limits `eval` leaves to write time.
  `POST /api/flags/{key}/evaluate` is a dry run of `eval.Evaluate`.

- **`auth/`** — `Service` in `service.go` issues/parses HS256 JWTs
  (`golang-jwt/jwt`) and hashes passwords with bcrypt. A human login token's
  claims are just `sub`/`exp`/`iat`; a service token issued via
  `GenerateServiceToken` for an application credential's OAuth2
  client-credentials exchange additionally carries a `typ: "service"` claim,
  which `AuthenticateToken` uses to resolve the subject against the
  application-credential store instead of `Users` — either way nothing
  beyond that is baked in, since `Service.Resolve`/`AuthenticateToken`
  re-fetch the live record and re-resolve permissions on every request.
  There is one seeded account: `bootstrap.go`'s `SeedAdminGroupAndUser`
  creates a configurable admin user (`AERENDIL_ADMIN_USERNAME` /
  `AERENDIL_ADMIN_PASSWORD`, bcrypt-hashed at startup) and an immutable,
  `System: true` Admin `Group` (`store.AdminGroupID = "admin"`) whose
  membership bypasses every permission check. All other access is
  group-based: `permissions.go` holds a flat catalog of permission strings
  (`PermFlagsRead/Write/Update/Delete`,
  `PermSegmentsRead/Write/Update/Delete`, `PermUsersRead/Create/Update/Delete`,
  `PermGroupsRead/Create/Update/Delete`, `PermAuditsRead`,
  `PermEnvironmentsRead/Create/Update/Delete`,
  `PermApplicationCredentialsRead/Create/Update/Delete`) attached to
  `store.Group.Permissions` and resolved live — no caching, nothing baked
  into the JWT — via `Service.Resolve`, so group/permission changes and
  deactivation take effect on a user's very next request. An application
  credential is never an admin and its permission set is exactly its own
  `Scopes` (restricted to `auth.CredentialScopes`, currently
  `flags:read`/`flags:write` only) rather than anything resolved through
  group membership — see `authenticateServicePrincipal`. There is no
  `RoleAdmin`/`RoleUser` constant anywhere in the codebase; don't assume
  that model.

- **`fqdp/`** — the FQDP binary protocol server described in
  `docs/fqdp.md`. **Currently a stub**: `server.go` implements the
  length-prefixed framing (`readFrame`) and accepts connections, but only the
  Handshake message type is even parsed, and it always responds with an
  "not implemented" `Error` frame (`ErrHandshakeNotImplemented`) — no session,
  Query, Subscribe, or Update handling exists yet. The accept loop does
  enforce a per-IP new-connection rate limit (`connLimiter`, `Error` 107;
  `AERENDIL_FQDP_CONN_LIMIT` / `AERENDIL_FQDP_CONN_WINDOW`). `message_types.go` /
  `errors.go` hold the wire constants. Treat `docs/fqdp.md` as the target
  spec, not a description of current behavior, when working in this package.
- **`eval/`** — the pure `docs/fqdp.md` §7 evaluator (conditions, segment
  membership, rollouts and bucketing), with no dependency on `store` so a Go
  SDK can reuse it. Its `Flag`/`Segment` types mirror the store's JSON form;
  `Evaluate` returns value, variation id, reason, `ruleId` and error kind,
  and `Validate` decides what counts as `malformed_flag`. Every `Validate`
  error wraps `ErrMalformed` plus one `Err*` reason, which the HTTP API maps
  to its error codes.

## UI architecture (`ui/src/`)

SvelteKit with server-side rendering; the app never talks to FQDP (browsers
can't hold raw TCP sockets) — it only calls the backend's HTTP API, and only
from server-side code (`+page.server.ts` / `lib/server/` / `routes/bff/`),
never directly from the browser.

- **`lib/server/*.ts`** are the only bridge to the backend API
  (`AERENDIL_API_ORIGIN` env var, default `http://127.0.0.1:8080`) — one
  file per resource (`auth.ts`, `flags.ts`, `groups.ts`, `users.ts`,
  `auditLog.ts`, `environments.ts`, `segments.ts`), each following the same
  shape: an `API_ORIGIN` const, bearer-token `fetch` calls, and (for mutations) a
  `{ x } | { error, status }` result union that mirrors the backend's real
  HTTP status verbatim. `auth.ts`'s `getSession()` reads the
  `aerendil.auth` httpOnly cookie and validates it against `/api/auth/me`
  on every call (no local session cache) — the JWT itself lives only in
  that cookie. `setAuthCookie`/`clearAuthCookie` manage it (`secure` in
  non-dev).
- **`lib/flags.ts`** holds the `docs/fqdp.md` §6 flag/segment types and the
  pure helpers behind the definition editors (`lib/components/RulesEditor`,
  `ConditionsEditor`, `ServeEditor`, `VariationsEditor`, `SegmentForm`).
  Flags and segments are edited per environment (the selected one), and the
  BFF passes definitions through unchanged: the backend validates them.
- **`routes/bff/**`** is the proxy layer client components' `apiRequest()`
  calls hit (see `lib/client/api.ts`) — each `+server.ts` there checks
  `hasPermission` and then calls the matching `lib/server/*.ts` bridge
  function, returning the backend's real HTTP status instead of SvelteKit
  form actions' embedded-status convention.
- **`lib/permissions.ts`**'s `hasPermission(session, perm)` is the shared
  gate used both server-side (`+page.server.ts` load functions, throwing
  `error(403, ...)`) and client-side (`Sidebar.svelte`'s nav visibility) —
  there is no dedicated `dashboard/admin/` route prefix; permission gating
  happens per-page.
- **`routes/login/+page.server.ts`** performs the login action;
  **`routes/dashboard/+layout.server.ts`** shows the pattern for protecting
  a route: call `getSession`, `redirect(303, '/login')` if absent, then
  spread the session plus any layout-wide data into `page.data`. Follow
  this same pattern for any new authenticated route rather than inventing a
  different guard.
- `Sidebar.svelte` groups related admin pages into a collapsible dropdown
  (`User management`, `Application Settings`) that's hidden entirely when
  none of its children are visible to the current user — follow this
  pattern for grouping new settings-style pages rather than adding flat
  top-level links.
- **`lib/paraglide/`** is generated i18n code (from `project.inlang` /
  `@inlang/paraglide-js`) — don't hand-edit files under here; add new
  strings to `messages/en.json` / `messages/nl-nl.json` instead.

## Conventions

- Backend Go code follows the existing package layout under
  `backend/internal/*` — keep new code inside the appropriate package rather
  than adding new top-level packages unless a new concern truly warrants one.
- Backend Go comments follow <https://go.dev/doc/comment>: package and
  exported-identifier doc comments start with their own name. Keep
  comments short — explain *why*, not what, and skip anything the code
  already says.
- HTTP API endpoints follow
  [docs/REST_API_Standards.md](./docs/REST_API_Standards.md). Known
  project-wide deviations: routes live under `/api` with no version segment,
  errors use the `{error, code}` body from `internal/api/errors.go` rather
  than problem+json, and timestamps are unix seconds. Paginated collections
  follow `GET /api/audits` (`internal/api/audits.go`): `?limit=` (1–100,
  anything else falls back to 25) and an opaque `?cursor=` in; the items
  array plus `page: {limit, total, start, end, prevCursor, nextCursor}` out,
  where `total` is exact, `start`/`end` are the 1-based inclusive row
  positions (0 on an empty page), and each cursor is omitted when nothing
  remains in that direction. The other collections (flags, users, groups,
  environments, application credentials) share that shape via `paginate`
  in `internal/api/pagination.go`, but opt-in: with neither param they
  return the full list and no `page`, and their cursor is an offset.
  Time-window filters are
  inclusive RFC 3339 `?from=`/`?to=` params (400 when malformed or
  reversed); the UI sets them with `lib/components/DateTimePicker.svelte`,
  which shows local time but submits UTC.
- UI code is formatted with Prettier and linted with ESLint (`pnpm run
  format` / `pnpm run lint`); match existing Svelte 5 + TypeScript idioms in
  `ui/src`.
- Local runs are configured through environment variables documented in
  [.env.example](./.env.example) (Raft node identity/storage, JWT secret,
  bootstrap admin credentials). Never commit real secrets; the checked-in
  defaults are for local development only.
- `docker-compose.yml` is the reference way to run the full stack locally.

## Go design patterns

Before you introduce a pattern in Go code, look it up on
[go-patterns.dev](https://go-patterns.dev/). Prefer its Go-native,
function-and-channel idioms over class-style SOLID patterns. For example, use
functional options instead of a factory or builder. If go-patterns.dev does
not cover the problem, use the Go version of the classic pattern on
[refactoring.guru](https://refactoring.guru/design-patterns/go). Reach for a
pattern only when the code needs it. A plain function or struct is still the
default.

**Use go-patterns.dev** where it overlaps with or replaces a classic pattern:

| Need | Use (go-patterns.dev) | Instead of (refactoring.guru) |
| ---- | --------------------- | ----------------------------- |
| Optional constructor settings | [Functional Options](https://go-patterns.dev/creational/functional-options) | Builder, Factory Method, Abstract Factory |
| Many required, validated settings | [Configuration Struct + Factory](https://go-patterns.dev/creational/configuration-struct-factory) (`NewX(cfg Config)`) | Builder |
| One shared, expensive instance | [Lazy Initialization](https://go-patterns.dev/creational/lazy-initialization) with `sync.Once`, passed in explicitly | Singleton (global access) |
| Stepwise query or DSL building | [Fluent Interfaces](https://go-patterns.dev/creational/fluent-interfaces), only when chaining reads naturally | Builder |
| Lazy, concurrent stream of values | [Generator](https://go-patterns.dev/generative/generator); for synchronous iteration, use stdlib `iter.Seq` instead | Iterator |
| Staged processing | [Pipeline](https://go-patterns.dev/generative/pipeline), [Fan-Out](https://go-patterns.dev/generative/fan-out), [Fan-In](https://go-patterns.dev/generative/fan-in) | Chain of Responsibility, Observer (for data flow) |
| Asynchronous result | [Future](https://go-patterns.dev/parallel-computing/future), [Error Group](https://go-patterns.dev/parallel-computing/errgroup) | Command (for deferred execution) |
| Caching in front of a dependency | [Map + `sync.RWMutex`](https://go-patterns.dev/stability/caching/with-map-and-rwmutex) by default; [`sync.Map`](https://go-patterns.dev/stability/caching/with-sync-map) only for read-heavy, disjoint keys; [expiring cache](https://go-patterns.dev/stability/caching/with-expiration) when entries need a TTL | Proxy (caching proxy) |
| Guarding a flaky dependency | [Retry](https://go-patterns.dev/stability/retry), [Timeout](https://go-patterns.dev/stability/timeout), [Circuit Breaker](https://go-patterns.dev/stability/circuit-breaker) | Proxy (protection proxy) |
| Multi-step atomic write | [Unit of Work](https://go-patterns.dev/database/unit-of-work), a callback that runs inside one transaction | Command, Memento (for rollback) |

These go-patterns.dev patterns have no classic counterpart and are always the
reference: [Worker Pool](https://go-patterns.dev/parallel-computing/worker-pool),
[Queuing](https://go-patterns.dev/parallel-computing/queuing),
[Parallel For Loop](https://go-patterns.dev/parallel-computing/parallel-for-loop),
[Map-Reduce](https://go-patterns.dev/parallel-computing/map-reduce),
[Semaphore](https://go-patterns.dev/sync/semaphore),
[Singleflight](https://go-patterns.dev/sync/singleflight),
[Drop](https://go-patterns.dev/stability/drop), and the
[channels article](https://go-patterns.dev/articles/channels). Follow its rule
that only the creator of a channel closes it.

Don't follow the go-patterns.dev
[Mutex](https://go-patterns.dev/sync/mutex) page, which uses a buffered
channel. Use `sync.Mutex` or `sync.RWMutex`. Avoid
[Configurable Object](https://go-patterns.dev/creational/configurable-object),
because setters after construction make the object mutable. Use functional
options instead.

**Use refactoring.guru** for everything else. Prefer small interfaces, or a
single `func` type where one method is enough:

- Creational: [Prototype](https://refactoring.guru/design-patterns/prototype/go/example).
  Use Abstract Factory only for real families of related types, not for
  configuration.
- Structural: [Adapter](https://refactoring.guru/design-patterns/adapter/go/example),
  [Bridge](https://refactoring.guru/design-patterns/bridge/go/example),
  [Composite](https://refactoring.guru/design-patterns/composite/go/example),
  [Decorator](https://refactoring.guru/design-patterns/decorator/go/example)
  (HTTP middleware is `func(http.Handler) http.Handler`),
  [Facade](https://refactoring.guru/design-patterns/facade/go/example),
  [Flyweight](https://refactoring.guru/design-patterns/flyweight/go/example),
  [Proxy](https://refactoring.guru/design-patterns/proxy/go/example) (for
  access control or logging, not caching or resilience).
- Behavioral: [Chain of Responsibility](https://refactoring.guru/design-patterns/chain-of-responsibility/go/example)
  (for request handling),
  [Command](https://refactoring.guru/design-patterns/command/go/example),
  [Mediator](https://refactoring.guru/design-patterns/mediator/go/example),
  [Memento](https://refactoring.guru/design-patterns/memento/go/example),
  [Observer](https://refactoring.guru/design-patterns/observer/go/example)
  (for event subscription),
  [State](https://refactoring.guru/design-patterns/state/go/example),
  [Strategy](https://refactoring.guru/design-patterns/strategy/go/example),
  [Template Method](https://refactoring.guru/design-patterns/template-method/go/example)
  (with an interface for the steps, since Go has no inheritance),
  [Visitor](https://refactoring.guru/design-patterns/visitor/go/example).

## Scope note

Only `backend/` has Go CI; only `ui/` has Node CI. When changing one side,
there's no need to run the other side's build/test unless the change is
cross-cutting. CodeQL and the Docker build-validation workflow run against
the whole repo regardless of which side changed.
