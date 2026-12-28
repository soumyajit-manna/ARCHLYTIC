# ARCHLYTIC

**Architecture meets Analytics.**

ARCHLYTIC is a full-stack GitHub repository intelligence workspace built with
React, Vite, Express, MongoDB, GitHub REST, npm registry data, and optional
Google Gemini integration.

The app is designed for developer-focused repository exploration:

- Repository metadata and evidence-based technical analysis
- Dedicated technology stack explorer and repository health dashboard
- Interactive architecture map
- Recursive dependency extraction and interactive dependency graph
- Repository comparison
- Repository-grounded AI assistant
- Persistent analysis history
- Five-minute per-repository data cache with request deduplication
- Saved repositories and account notifications
- JSON/PDF analysis report export
- Dark/light themes and responsive desktop dashboard

## Project structure

```text
frontend/
  src/
    components/       Shared, landing, dashboard, analysis, and graph UI
    context/          Authentication, theme, and notification state
    pages/            Landing, auth, dashboard, history, and analysis routes
    services/         Axios API clients
    utils/            Data formatting, graph, navigation, and report helpers
  test/              Frontend Node tests
backend/
  src/
    config/           MongoDB connection
    controllers/      HTTP request handlers
    middleware/       Auth, validation, rate limiting, and errors
    models/           Mongoose models
    routes/           Express API routes
    services/         GitHub, analysis, dependencies, comparison, AI, history
    utils/            Shared backend helpers
  test/              Backend Node tests
```

The root `package.json` manages `frontend` and `backend` as npm workspaces.

## Requirements

- Node.js 20.19+ or 22.12+
- npm 10+
- MongoDB instance for authentication and persistent account data
- Optional GitHub token for higher GitHub API limits
- Optional Gemini API key for repository assistant endpoints

## Getting started

1. Install dependencies from the repository root:

   ```sh
   npm install
   ```

2. Create local environment files:

   ```sh
   copy frontend\.env.example frontend\.env
   copy backend\.env.example backend\.env
   ```

3. Configure `backend/.env`:

   - `MONGODB_URI`
   - `JWT_SECRET` with at least 32 characters
   - Optional `GITHUB_TOKEN`
   - Optional `GEMINI_API_KEY`
   - `CLIENT_URL=http://localhost:5173`

4. Start frontend and backend:

   ```sh
   npm run dev
   ```

The frontend runs at `http://localhost:5173`.
The backend runs at `http://localhost:5000`.
The health endpoint is `http://localhost:5000/api/health`.

## Environment variables

| Variable | Location | Purpose |
| --- | --- | --- |
| `PORT` | Backend | HTTP port; defaults to `5000` |
| `NODE_ENV` | Backend | Set to `production` for deployment |
| `MONGODB_URI` | Backend | MongoDB connection string |
| `JWT_SECRET` | Backend | Random secret of at least 32 characters |
| `JWT_EXPIRES_IN` | Backend | JWT lifetime; defaults to `7d` |
| `CLIENT_URL` | Backend | Exact frontend origin |
| `TRUST_PROXY` | Backend | Set to `1` only behind one trusted proxy |
| `GITHUB_TOKEN` | Backend | Optional GitHub REST API token |
| `GEMINI_API_KEY` | Backend | Optional Gemini API key |
| `VITE_API_URL` | Frontend | API base URL; local default is `http://localhost:5000/api` |

Never commit real `.env` files or expose MongoDB, GitHub, or Gemini credentials
through `VITE_*` variables.

## Main features

### Repository analysis

The protected repository overview uses:

`GET /api/analysis/:owner/:repo`

It combines:

- Repository metadata and statistics
- Language byte shares
- Up to 10 recent commits
- Returned contributor samples
- Root-level structure and technology evidence
- Evidence-based health observations
- Repository health score assessment
- Repository insights

The app does not infer lifetime activity, quality scores, missing values, or
security certifications. GitHub samples and returned metadata are clearly
identified as bounded evidence.

#### Codebase Statistics (estimated LOC)

The repository overview includes an estimated lines-of-code summary computed
from accessible file contents. It does not use GitHub's language byte totals as
line counts. The response reports total, code, comment-only, and blank lines;
language totals; eligible files discovered; analyzed, failed, and skipped
files; coverage; and whether repository-tree discovery completed. Coverage is
the percentage of discovered eligible files successfully analyzed. Failed or
skipped files are never treated as zero-line files.

The inclusion policy covers JavaScript (`.js`, `.jsx`, `.mjs`, `.cjs`),
TypeScript (`.ts`, `.tsx`), Python (`.py`), Java (`.java`), HTML (`.html`,
`.htm`), CSS (`.css`, `.scss`, `.sass`), JSON (`.json`), Markdown (`.md`), PHP
(`.php`), Go (`.go`), Rust (`.rs`), C/C++ (`.c`, `.cc`, `.cpp`, `.cxx`, `.h`,
`.hh`, `.hpp`, `.hxx`), Ruby (`.rb`), Kotlin (`.kt`, `.kts`), and Swift
(`.swift`). Counts are physical lines; blank lines and comment-only lines are
reported separately, and inline comments remain part of code lines. Comment
classification is heuristic and may not recognize every language-specific
construct.

Dependency/vendor and generated output is excluded, including `.git`,
`node_modules`, `bower_components`, `vendor`, `dist`, `build`, `coverage`,
`target`, `out`, `.next`, `.nuxt`, `.turbo`, `.venv`, `venv`, `pods`,
`generated`, and `__generated__` directories. Dependency lockfiles (such as
`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`, and
`Gemfile.lock`), generated/minified files, binary content, and invalid UTF-8
are also excluded or skipped.

Collection is bounded to 200 files, 1 MiB per file, 20 MiB total, six
concurrent file requests, and 20 seconds. GitHub tree truncation, inaccessible
files, the existing 10,000-entry tree cap, and collection limits make the
estimate partial; the UI calls out these limitations rather than presenting
the result as a complete repository-wide count. Historical analyses created
before this feature may not contain LOC statistics; run a fresh analysis to
collect them.

### Technology Stack

The technology stack is available as a dedicated repository page and sidebar
item:

`/dashboard/repositories/:owner/:repo/technology`

It presents detected technologies in an expandable category tree with evidence,
version and confidence details, and application-level breakdowns for
multi-application repositories. Technology evidence is separate from GitHub's
language byte statistics.

### Repository health assessment

The health dashboard is a standalone repository page and direct sidebar item:

`/dashboard/repositories/:owner/:repo/health-score`

The authenticated endpoint is `GET /api/analysis/:owner/:repo/health-score`.
The assessment uses evidence from the repository analysis pipeline and scores
five categories: Documentation (20%), Dependencies (20%), Security (25%),
Maintenance (15%), and Code Quality (20%). The dashboard shows category and
overall scores, coverage, confidence, evidence-backed findings, severity
filters, unavailable checks, and recommendations derived from findings.

Unavailable checks are not treated as zero or as passing. A category with less
than 50% evidence coverage is labelled **Insufficient evidence**; an overall
score with low coverage must not be read as a complete assessment.

### Repository data caching

Repository analysis, architecture tree, dependencies, and health-score data
are cached in browser memory for up to five minutes. Concurrent requests for
the same repository data are deduplicated. Explicit refreshes can bypass the
cache and invalidate related data. The cache is cleared when the page is
reloaded.

### Architecture map

The architecture page resolves the default branch commit and Git tree, then
builds a bounded React Flow map.

- Recursive Git tree request
- 10,000-entry local cap
- GitHub truncation and invalid-entry reporting
- Search, filters, fit/reset, zoom/pan, fullscreen, minimap
- Directory containment and technology evidence edges only
- No import/dependency inference

### Dependency analysis

The dependency page is available at:

`/dashboard/repositories/:owner/:repo/dependencies`

It discovers supported dependency files recursively throughout the repository:

- `package.json`
- `package-lock.json`
- `yarn.lock`
- `pnpm-lock.yaml`

Generated directories are excluded:

- `node_modules`
- `.git`
- `dist`
- `build`
- `coverage`

The scanner supports:

- npm lock v1 and v2/v3
- Yarn classic/Berry-compatible lock entries
- pnpm lock/importer/snapshot data
- Direct and transitive relationships
- Production, development, peer, and mixed classifications
- Requested version ranges separate from resolved versions
- Missing, invalid, and unsupported lockfile reporting
- Truncated recursive-tree fallback using contents traversal

Nested applications remain separate. For example, a repository with
`frontend`, `admin`, and `backend` manifests creates separate application
groups while also displaying repository-wide aggregated statistics.

The dependency page includes:

- Overall and application-specific summary cards
- All/Frontend/Admin/Backend-style application selector
- React Flow relationship graph
- Search, relationship/type/status filters
- Fit screen, reset, zoom/pan, fullscreen, minimap
- 300-node graph cap with an explicit limited notice
- Recharts distribution, version status, and category charts
- Searchable/filterable/sortable/paginated table
- Shared package details drawer
- npm registry latest-version verification
- Semver update classification

Latest-version verification is capped at 300 unique package names per request.
Unknown registry failures remain `Unknown`; they are never presented as
outdated.

### Repository comparison

The protected comparison page accepts two or three public repository URLs.
It reports:

- Language byte shares
- Repository metadata
- Recent commit samples
- Contributor samples
- Technology evidence
- Root structure
- Shared and unique evidence

Comparison results remain bounded and evidence-based. No quality ranking or
missing-data inference is generated.

### Repository-grounded AI assistant

The assistant is available at:

`/dashboard/repositories/:owner/:repo/ai-assistant`

It uses Google's official `@google/genai` SDK and Gemini Interactions API.
Repository context, architecture, and explicitly selected source files are
provided to the model. Repository source is treated as untrusted data.

AI safety and limits:

- Authenticated HTTP-only session required
- Eight requests per user per five minutes
- Two source files and 32 KB total source limit
- 20 KB per source file
- Credential/private-key files rejected
- Common secret formats redacted
- Stateless provider requests
- Bounded conversation history
- 40-second per-attempt timeout and one bounded retry

Saved conversations and turns are stored in MongoDB. Source files themselves
are not persisted.

### Analysis history

Every complete repository analysis creates a new user-scoped history record.
Partial/fatal analyses may be stored as failed history metadata.

History supports:

- Search by repository name
- Language/status filters
- Newest/oldest sorting
- Pagination
- Summary totals and unique repository count
- Individual and delete-all operations
- Exact historical snapshot details

Historical details do not run a new GitHub or Gemini analysis. They display
the stored snapshot exactly as saved.

### Saved repositories and notifications

Saved repositories are persisted per authenticated user. The dashboard
notification center persists account-scoped:

- Saved repository add/remove events
- AI response completion events
- Session-ended events

Notifications are paginated and retained for 30 days using MongoDB TTL.

Login, registration, and logout retry once after selected transient transport
failures. Registration and logout requests use idempotency keys so a retry
does not create duplicate accounts or logout notifications. HTTP response
errors are not retried.

### Report export

The live repository overview and historical details pages provide:

- JSON download of the exact analysis snapshot
- Direct PDF download using `jsPDF`
- Repository metadata, statistics, languages, activity, contributors,
  structure, technology evidence, insights, and unavailable sections

PDF/JSON export does not run a new GitHub or Gemini request.

### Responsive behavior

The project uses a desktop-first dashboard.

- Tablet widths use a compact 58px sidebar.
- Phone CSS widths (`<=540px`) show a clear Desktop site/Desktop mode prompt.
- Users can enable desktop mode from the browser menu and reload.
- Landing/auth pages retain normal responsive behavior.
- Graphs, tables, details drawers, and dashboard panels avoid overlap at
  supported desktop/tablet widths.

## API overview

Authentication and account routes require cookies/session where noted.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register and issue session cookie |
| `POST` | `/api/auth/login` | Login and issue session cookie |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `GET` | `/api/auth/me` | Return current user |
| `PATCH` | `/api/auth/profile` | Update profile |
| `PATCH` | `/api/auth/password` | Change password |
| `DELETE` | `/api/auth/account` | Delete account and dependent data |

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API health check |
| `GET` | `/api/analysis/:owner/:repo` | Complete repository analysis |
| `GET` | `/api/analysis/:owner/:repo/health-score` | Evidence-based repository health assessment |
| `GET` | `/api/analysis/:owner/:repo/tree` | Architecture tree |
| `GET` | `/api/dependencies/:owner/:repo` | Dependency extraction and registry status |
| `POST` | `/api/comparison` | Repository comparison |

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/analysis-history` | Paginated user history |
| `GET` | `/api/analysis-history/:id` | Historical snapshot details |
| `DELETE` | `/api/analysis-history/:id` | Delete one record |
| `DELETE` | `/api/analysis-history` | Delete all user history |

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/saved-repositories` | List saved repositories |
| `GET` | `/api/saved-repositories/:owner/:repo` | Check saved status |
| `PUT` | `/api/saved-repositories/:owner/:repo` | Save repository |
| `DELETE` | `/api/saved-repositories/:owner/:repo` | Remove repository |

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/notifications` | Paginated account notifications |
| `PATCH` | `/api/notifications/read-all` | Mark all notifications read |
| `PATCH` | `/api/notifications/:id` | Mark one notification read |
| `DELETE` | `/api/notifications` | Clear account notifications |

AI routes are documented in `backend/src/routes/ai.js`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run frontend and backend together |
| `npm run build` | Create frontend production build |
| `npm run server` | Run backend with nodemon |
| `npm run client` | Run Vite frontend |
| `npm run test --workspace backend` | Run backend tests |
| `npm run test --workspace frontend` | Run frontend tests |
| `npm run start --workspace backend` | Start backend without nodemon |

## Testing

Run all test suites:

```sh
npm run test --workspace backend
npm run test --workspace frontend
```

Backend tests cover:

- Authentication and session behavior
- Repository analysis
- Health-score calculation, evidence coverage, findings, and API protection
- Dependency parsers and recursive discovery
- npm/Yarn/pnpm lockfiles
- Registry verification and semver classification
- Comparison
- Analysis history
- Saved repositories
- AI security and conversation history
- Account deletion and isolation

Frontend tests cover:

- Dependency filtering, graph nodes/edges, and graph cap
- Repository health dashboard and data-cache behavior
- Technology stack tree and repository navigation
- Analysis history query/page states
- Report JSON/PDF generation
- Architecture, navigation, and repository context
- Comparison chart data
- Auth navigation
- Dashboard notifications

## Deployment

### Backend

Deploy the repository root as a Node.js service:

- Install: `npm ci`
- Start: `npm run start --workspace backend`
- Set production `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, and optional
  `GITHUB_TOKEN`/`GEMINI_API_KEY`
- Set `TRUST_PROXY=1` only behind exactly one trusted proxy

Use a fixed backend egress IP or private/VPC connectivity if the production
database network policy requires a narrow Atlas allowlist.

### Frontend

For Vercel:

- Root: `frontend`
- Build: `npm run build`
- Output: `dist`
- Set `VITE_API_URL` to the deployed backend API ending in `/api`

The included `frontend/vercel.json` rewrites client-side routes to Vite.

For cross-origin cookies, use HTTPS and configure `CLIENT_URL` exactly.
Same-site custom domains are recommended where possible.

## Known limitations

- Registry latest-version verification is capped at 300 unique package names
  per request.
- Dependency graph rendering is capped at 300 nodes.
- Architecture tree rendering is capped at 10,000 normalized entries.
- GitHub recursive-tree truncation fallback depends on contents API traversal.
- A missing/invalid lockfile cannot produce verified transitive relationships.
- npm registry metadata can be unavailable for private/unpublished packages.
- AI provider quota and valid Gemini credentials are required for real AI output.
- Authentication, AI, and notification limits are process-local unless an edge
  or shared limiter is configured.
- Health assessments do not currently verify dependency advisories, package
  freshness, manifest-lockfile consistency, release activity, or secret values.
  Sensitive-looking filenames are filename-only signals; the assessment is not
  a comprehensive security scan.
- Phone-sized CSS viewports are intentionally gated to Desktop mode because
  the dashboard and graph workspace require desktop-width interaction.

## Project credit

Created by **Soumyajit**.
