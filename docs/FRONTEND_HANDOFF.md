# HireLens — Frontend Handoff

Everything a frontend developer needs to work on the HireLens React app:
what it does, how it's wired, every backend endpoint it can call (with exact
request/response shapes and error codes), and the gotchas.

---

## 1. Product in one paragraph

A recruiter pastes a **job description**; the backend LLM-extracts its
requirements and saves it. The recruiter then uploads one or more **resume
PDFs** against that job; the backend parses each PDF, extracts structured
data, scores the candidate with a deterministic engine, has the LLM write
a narrative, and saves an **evaluation**. The UI shows per-candidate results,
a ranked list per job, and a dashboard across all jobs. There is no auth.

---

## 2. Stack and setup

| | |
|---|---|
| Framework | React 18 + Vite 6 |
| Routing | `react-router-dom` v7 (`<Routes>` in `src/App.jsx`) |
| HTTP | Axios (single instance in `src/api/client.js`) |
| Styling | CSS Modules (`*.module.css`) + globals in `src/index.css` |
| State | Local `useState`, the `useAsync` hook, and `JobsContext` (shared job list). No store library. |
| Deploy | Vercel (`vercel.json` rewrites all paths to `index.html` for SPA routing), or Docker (`Dockerfile` dev, `Dockerfile.prod`) |

```bash
cd frontend
cp .env.example .env      # set VITE_API_BASE_URL
npm install
npm run dev               # http://localhost:5173
npm run build             # production build to dist/
```

**Env var**

| Name | Default | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api/v1` | Full base including `/api/v1`, no trailing slash. Baked in at build time. |

The backend only allows browser calls from origins listed in its
`CORS_ORIGINS` env var (comma-separated). A new frontend host must be
added there or every request fails with a CORS error.

Swagger UI for the live backend: `http://localhost:8000/docs`.

---

## 3. Routes (pages)

| Path | Page component | What it does | API calls |
|---|---|---|---|
| `/` | `DashboardPage` | Dismissible 3-step intro, stat cards with score gauge, last 10 evaluations with delete | `GET /dashboard`, `DELETE /evaluations/{id}` |
| `/jobs` | `JobDescriptionPage` | Create a job (textarea, 20,000-char cap, inline validation) + list of existing jobs. `/jobs#new` focuses the textarea. | `POST /jobs`, `GET /jobs` |
| `/jobs/:jobId/upload` | `UploadResumePage` | Stepper, PDF dropzone with per-file checks, upload then scoring progress, batch error with retry, role requirements and score weights | `GET /jobs/{id}`, `POST /jobs/{id}/candidates` |
| `/jobs/:jobId/results?ids=a,b,c` | `EvaluationResultsPage` | Batch summary: stats strip plus one card per candidate with rank | `GET /jobs/{id}`, `GET /evaluations/{id}` × N |
| `/jobs/:jobId/ranking?page=N` | `CandidateRankingPage` | Requirements strip, ranked table (10 per page, server-paginated) with repeat-score note and delete | `GET /jobs/{id}`, `GET /jobs/{id}/candidates?page=N&page_size=10`, `DELETE /evaluations/{id}` |
| `/jobs/:jobId/evaluations/:evaluationId` | `CandidateDetailsPage` | Score ring, recommendation, weighted breakdown, skills, assessment, delete | `GET /evaluations/{id}`, `GET /jobs/{id}`, `DELETE /evaluations/{id}` |
| `*` | `NotFoundPage` | 404 with link home | — |

All routes render inside `AppLayout`: a dark `Sidebar` (Dashboard, Job descriptions,
the 5 newest jobs with evaluation counts, and an API status footer from
`GET /health`) next to the page.

### User flow

```
/jobs  --create job-->  /jobs/:id/upload  --evaluate-->  /jobs/:id/results
                                                              |
  /  (dashboard) ------------------------------------+       v
                                                     +--> /jobs/:id/evaluations/:evalId
  /jobs  --"View ranking"-->  /jobs/:id/ranking  ----+
```

---

## 4. API reference

Base URL: `VITE_API_BASE_URL` (e.g. `http://localhost:8000/api/v1`).
All bodies are JSON unless noted. IDs are UUID strings. Timestamps are
ISO-8601 strings.

### Scores — read this first

- **Overall `score`**: float on a **1.0–10.0** scale, one decimal
  (`1 + weighted_0_to_1 × 9`).
- **`fit_level`**: string, derived from the score by the backend (never by the LLM):

  | `fit_level` | Rule |
  |---|---|
  | `"Strong Fit"` | score ≥ 7.5 |
  | `"Moderate Fit"` | 5.0 ≤ score < 7.5 |
  | `"Weak Fit"` | score < 5.0 |

- **`score_breakdown.*`**: five floats on a **0–1** scale (render as %).
  Weights used to compute the overall score:

  | Field | Label in UI | Weight |
  |---|---|---|
  | `skill_score` | Skills | 40% |
  | `experience_score` | Experience | 20% |
  | `education_score` | Education | 15% |
  | `semantic_score` | Semantic similarity | 15% |
  | `project_score` | Project relevance | 10% |

- **How the components are computed (scoring version `match-v2`):**
  - *Skills*: the candidate's skill pool is their skills list **plus**
    the technologies named in their jobs and projects. Matching ignores
    case, versions and filler words ("Strong Python experience" = "Python"),
    understands common aliases (AWS / Amazon Web Services, REST / RESTful
    APIs, K8s / Kubernetes, Postgres / PostgreSQL…) and tolerates typos,
    but keeps different technologies apart (Java ≠ JavaScript,
    React ≠ React Native). Score = 75% required matched + 25% preferred.
  - *Experience*: only months in roles relevant to the job (role mentions
    a job skill or focus term) count toward the required years.
  - *Education*: recognises degree abbreviations (B.Tech, B.E., BSc, MCA,
    M.Tech, MBA, PhD, diploma…). "Or equivalent experience" in the job
    softens a missing degree.
  - *Project relevance*: how much of the job's domain and keywords appear
    in the candidate's projects, experience and summary.
- **Current evaluation.** A candidate can be scored more than once for
  a job. Only the **latest** evaluation per candidate + job counts: the
  ranking, dashboard stats and job `candidate_count` all use it.
  Re-scoring with the same scoring version replaces that evaluation in
  place (same `evaluation_id`, new `created_at`).

### 4.1 `GET /health`

Liveness and DB check. Not used by the UI today.

```json
{ "status": "ok", "version": "0.1.0",
  "components": [{ "name": "database", "status": "up", "detail": null }] }
```
`status` is `"ok"` or `"degraded"`. Always HTTP 200.

### 4.2 `GET /dashboard`

Totals across all jobs.

```json
{
  "candidate_count": 12,
  "average_score": 6.4,
  "strong_match_count": 3,
  "recent_evaluations": [
    {
      "evaluation_id": "uuid",
      "job_id": "uuid",
      "candidate_name": "Jane Doe",
      "job_title": "Senior Backend Engineer",
      "score": 8.1,
      "fit_level": "Strong Fit",
      "created_at": "2026-12-01T10:22:31.123Z"
    }
  ]
}
```

- `average_score` is `null` when there are no evaluations (UI shows "—").
- `recent_evaluations`: newest first, **max 10**.
- `candidate_count` counts unique **candidates** (deduped by email);
  `strong_match_count` counts **evaluations**. So the two can use
  different units.

### 4.3 `POST /jobs/extract` (preview, not used by the UI)

LLM-extracts a job description **without saving it**.

Request: `{ "text": "..." }` (same rules as `POST /jobs`).
Response: `JobExtraction` (see 4.5 `structured_data`). Errors: 422, 502.

### 4.4 `POST /jobs`: create a job

Request:
```json
{ "text": "Full job description text..." }
```
- `text`: 1–20,000 chars **after** control and zero-width characters are
  stripped. Whitespace-only text is rejected.

Response **201**:
```json
{ "job_id": "uuid", "job_title": "Senior Backend Engineer" }
```
`job_title` is LLM-extracted. Falls back to `"Untitled role"`.

Slow, because it makes one LLM call (several seconds). Show a busy state;
the UI uses "Analyzing…".

Errors: `422` validation (empty or too long), `502` LLM failure, `503` provider unreachable.

### 4.5 `GET /jobs`: list jobs

Response **200**: array, newest first.
```json
[
  { "job_id": "uuid", "title": "Senior Backend Engineer",
    "candidate_count": 4, "created_at": "2026-12-01T09:00:00Z" }
]
```
`candidate_count` here = number of **evaluations** run against the job.

### 4.6 `GET /jobs/{job_id}`: job detail

Response **200**:
```json
{
  "job_id": "uuid",
  "title": "Senior Backend Engineer",
  "raw_text": "original pasted text",
  "structured_data": {
    "job_title": "Senior Backend Engineer",
    "required_skills": ["Python", "PostgreSQL"],
    "preferred_skills": ["Kubernetes"],
    "required_experience_years": 5,
    "education_requirements": ["Bachelor's in Computer Science"],
    "responsibilities": ["..."],
    "domains": ["fintech"],
    "keywords": ["..."]
  },
  "created_at": "2026-12-01T09:00:00Z"
}
```
Every `structured_data` field can be `null` or `[]`. Treat them as optional.
Today the UI only uses `title`. `structured_data` could power a
"job requirements" panel later.

Errors: `404` unknown job, `422` malformed UUID.

### 4.7 `POST /jobs/{job_id}/candidates`: evaluate resumes

**multipart/form-data**, one or more parts named **`files`**:

```js
const fd = new FormData();
files.forEach(f => fd.append("files", f));
await apiClient.post(`/jobs/${jobId}/candidates`, fd, { onUploadProgress });
```

Per-file constraints (enforced by the server):
- Must be a real PDF (extension and `%PDF` signature) → else `400`
- Not empty → else `400`
- ≤ **10 MB** → else `413`
- Must contain extractable text: scanned or image-only PDFs fail → `422`
- Extracted text ≤ **15,000 chars** (rejected, not truncated) → `413`
- Corrupted PDF → `422`

Response **201**:
```json
{ "job_id": "uuid", "evaluation_ids": ["uuid", "uuid"] }
```
`evaluation_ids` come back **in the same order as the uploaded files**.

Behaviour to design around:
- **All-or-nothing.** If any one file fails (bad PDF, LLM rate limit),
  the whole request fails and **nothing is saved**. When the failure is
  tied to one file, the error body also carries **`file_name`** (see §5),
  so the UI can flag that file. Validate type and size on the client
  before upload.
- **Long-running.** Each resume needs 2 LLM calls plus embeddings. The upload
  progress bar only covers the byte transfer, so after it hits 100%
  the request keeps going. Show an "Evaluating…" state after 100%.
  Axios has no timeout configured, so keep it that way or set a generous one.
- **Candidate dedupe.** Candidates are matched by extracted email
  (case-insensitive). Re-uploading the same person for the same job
  **replaces** their score for that job (the ranking keeps one row per
  person). If no name is extracted, the name is `"Unknown Candidate"`.
- Duplicate files in one batch return duplicate ids; de-duplicate before
  fetching.
- Gemini free tier is heavily rate-limited, so expect `502`s during testing.

Errors: `400`, `404` (job), `413`, `422`, `502`, `503`.

### 4.8 `GET /jobs/{job_id}/candidates`: ranked candidates

Query params:

| Param | Type | Default | Range |
|---|---|---|---|
| `page` | int | 1 | ≥ 1 |
| `page_size` | int | 20 | 1–100 |

Response **200**:
```json
{
  "job_id": "uuid",
  "page": 1,
  "page_size": 10,
  "total": 23,
  "candidates": [
    { "rank": 1, "candidate_id": "uuid", "evaluation_id": "uuid",
      "name": "Jane Doe", "score": 8.1, "fit_level": "Strong Fit",
      "evaluation_count": 1 }
  ]
}
```
- Sorted by score descending, with ties broken by skill score, then
  earliest evaluated, then ID. The order is stable across requests.
- `rank` is the **absolute** position across all pages, not the
  position within the page.
- One row per **candidate** (their current evaluation). `evaluation_count`
  is how many times they've been scored for this job; when it's > 1 the
  UI shows "Scored N times for this role · latest shown". Use
  `evaluation_id` as the React key.
- Total pages: `Math.ceil(total / page_size)`.

Errors: `404` job, `422` bad params.

### 4.9 `GET /evaluations/{evaluation_id}`: full evaluation

Response **200**:
```json
{
  "evaluation_id": "uuid",
  "candidate_id": "uuid",
  "candidate_name": "Jane Doe",
  "job_id": "uuid",
  "job_title": "Senior Backend Engineer",
  "score": 8.1,
  "fit_level": "Strong Fit",
  "score_breakdown": {
    "skill_score": 0.875,
    "experience_score": 1.0,
    "education_score": 0.8,
    "semantic_score": 0.71,
    "project_score": 0.6
  },
  "matched_skills": ["Python", "PostgreSQL"],
  "missing_required_skills": ["Kafka"],
  "matched_preferred_skills": ["Docker"],
  "strengths": ["..."],
  "relevant_experience": ["..."],
  "concerns": ["..."],
  "recommendation": "Advance to technical interview ...",
  "created_at": "2026-12-01T10:22:31Z",
  "rank": 2,
  "rank_total": 23
}
```
- `rank` / `rank_total`: this evaluation's position in the job's ranking.
  Both are `null` for an older, superseded evaluation; hide the rank then.
- `score`, `fit_level`, `score_breakdown`, and the three skill lists are
  computed deterministically.
- `strengths`, `relevant_experience`, `concerns`, and `recommendation`
  are LLM-written text. Render them as plain text, never as HTML.
- Every list can be empty. `recommendation` can be `""`.

Errors: `404`, `422` malformed UUID.

### 4.10 `DELETE /evaluations/{evaluation_id}`

Response **204**, no body. Removes the candidate from that job's ranking:
this evaluation **and any earlier ones for the same candidate + job**
(otherwise an older score would reappear). The candidate record stays,
so the dashboard's `candidate_count` doesn't go down.
After a delete, refetch any list that showed it.

Errors: `404` if already gone.

### 4.11 `POST /resumes/parse` and `POST /resumes/extract` (debug, not used by UI)

Both take multipart with a single part named **`file`** and save nothing.

- `/resumes/parse` → `{ file_name, page_count, character_count, text }`
- `/resumes/extract` → `ResumeExtraction`:
  `{ name, email, phone, location, summary, skills[], education[{degree, field, institution, start_date, end_date}], experience[{job_title, company, start_date, end_date, duration_months, responsibilities[], technologies[]}], projects[{name, description, technologies[], responsibilities[]}], certifications[] }`

Same PDF errors as 4.7.

### Endpoints that don't exist (yet)

No auth, no job update or delete, no candidate list or detail endpoint,
no single-resume re-evaluation, no search or filter, no file download
(original PDFs aren't stored).

---

## 5. Error handling contract

| Source | Body shape |
|---|---|
| App errors (400/404/413/422 PDF/502/503) | `{ "detail": "Human-readable message" }`; upload errors tied to one file add `"file_name": "scan.pdf"` |
| Request validation (422 from FastAPI/Pydantic) | `{ "detail": [ { "loc": [...], "msg": "...", "type": "..." } ] }`, an **array** |
| Unhandled | `500 { "detail": "Internal server error" }` |

`getErrorInfo(error)` in `src/api/client.js` is the single place errors
are read. It returns `{ status, title, message, fieldErrors, fileName }`. Backend
`detail` strings are never shown raw: `title`/`message` come from a copy
table keyed by status (below). For FastAPI's 422 list, `fieldErrors`
holds one `{ field, message }` per entry so forms can show them inline.
With no response at all (network down, CORS), `status` is `null`.
`getErrorMessage(error)` returns just the message.

| Status | Meaning for UI |
|---|---|
| 400 | Bad file (not a PDF or empty) |
| 404 | Job or evaluation not found (deleted, bad link) |
| 413 | File > 10 MB or resume text > 15k chars |
| 422 | Validation failure, or unreadable/scanned PDF |
| 502 | LLM or embedding provider failed (often rate limit), so retry later |
| 503 | Upstream unreachable |

---

## 6. Frontend code map

### API layer: `src/api/`

| File | Function | Endpoint |
|---|---|---|
| `client.js` | `apiClient` (axios instance), `getErrorInfo(err)`, `getErrorMessage(err)` | — |
| `health.js` | `getHealth()` | `GET /health` |
| `dashboard.js` | `getDashboardStats()` | `GET /dashboard` |
| `jobs.js` | `listJobs()` | `GET /jobs` |
| | `getJob(jobId)` | `GET /jobs/{id}` |
| | `createJob(text)` | `POST /jobs` |
| | `evaluateCandidates(jobId, files, onUploadProgress)` | `POST /jobs/{id}/candidates` |
| | `getCandidateRanking(jobId, { page, pageSize })` | `GET /jobs/{id}/candidates` |
| `evaluations.js` | `getEvaluation(evaluationId)` | `GET /evaluations/{id}` |
| | `deleteEvaluation(evaluationId)` | `DELETE /evaluations/{id}` |

All functions return `response.data` and throw on non-2xx. Pages never
call axios directly.

### State

- `useAsync(asyncFn, deps)` (`src/hooks/useAsync.js`) returns
  `{ data, error, isLoading, refetch }`. `error` is the `getErrorInfo`
  object, so pages can branch on `error.status === 404`. Results from a
  stale run (after unmount or a newer run) are ignored.
- `JobsContext` (`src/context/JobsContext.jsx`): `useJobs()` gives
  `{ jobs, error, isLoading, refreshJobs }`; `useJobEvaluationCount(jobId)`
  gives one job's count. Call `refreshJobs()` after creating a job,
  scoring resumes or deleting an evaluation.

### Helpers: `src/lib/`

| File | What's in it |
|---|---|
| `scoring.js` | Fit thresholds (7.5 / 5.0), `SCORE_COMPONENTS` with weights, `fitTone`, `scorePercent`, `fitExplanation`. Mirrors the backend; the API's `fit_level` is always what's displayed. |
| `format.js` | `formatScore`, `formatDate` ("1 Dec 2026"), `formatDateTime`, `formatRelative` ("12 min ago"), `formatBytes`, `pluralize`, `initials` ("?" for Unknown Candidate) |
| `files.js` | `validateResumeFile` (not a PDF, empty, over 10 MB), `fileKey` for de-duplication |
| `requirements.js` | `summarizeRequirements(structured_data)` into skills, experience, education and domain strings |

### Components: `src/components/`

| Component | Purpose |
|---|---|
| `layout/AppLayout`, `layout/Sidebar` | Shell, dark sidebar, recent jobs, API status |
| `common/PageHeader` | Breadcrumbs, eyebrow, title, subtitle, actions |
| `common/Button` | `variant` primary / secondary / danger / dangerSolid / ghost, `size` md / sm, `icon`, `iconRight`, `iconOnly`, `to` (renders a Link) |
| `common/Card` | Surface with optional title / subtitle / aside; `flush` for edge-to-edge tables |
| `common/Icon` | Inline SVG icon set (no icon dependency) |
| `common/FitBadge`, `common/ScoreMeter`, `common/Avatar`, `common/Chip` | Fit pill, 1–10 bar (optional threshold ticks), initials avatar, skill chips (dark / outline / muted / matched / missing / preferred) |
| `common/Alert` | Inline warning / danger / info banner with optional actions |
| `common/EmptyState`, `common/ErrorState`, `common/NotFoundState`, `common/Skeleton` | Empty, failed (with retry), 404 and loading states |
| `common/ConfirmDialog` | Modal for deletes; Escape cancels, focus starts on Cancel |
| `common/Table.module.css` | Shared table styles for candidate lists |
| `upload/FileDropzone`, `upload/FileList` | Drop or browse; list with Ready / flagged status per file |
| `evaluation/ScoreRing`, `evaluation/ScoreComposition`, `evaluation/RoleRequirements` | Score donut, "How the score is built", "What this role needs" |

### Design tokens

Defined in `src/index.css`: Ink `#111111`, Cobalt `#2447D6` (the only
accent, for actions and links), Deep cobalt `#1A36A8` (hover), Cobalt
light `#A8B8FF` (accent on dark), Graphite `#616161` (secondary text),
Paper `#F7F7F7` (background). Fit colours: Strong `#12A15A` / text
`#0B6B3A`, Moderate `#E08A00` / `#8A4B00`, Weak `#E5484D` / `#B42318`.
Type is Inter, with JetBrains Mono for numbers.

---

## 7. Known gaps and gotchas

1. **Old scores stay old.** Evaluations made before scoring `match-v2`
   keep their earlier (stricter) scores until the resume is uploaded again.
2. **Failed files.** Client-side checks catch wrong type, empty and
   over-10 MB files before upload. Scanned PDFs are only caught by the
   server; the failed file is then named (`file_name`) and flagged in the
   list, and must be removed before scoring again.
3. **Upload progress is bytes only.** After 100% the UI switches to an
   indeterminate "Scoring…" state; the API reports no per-resume progress.
4. **One row per person.** Re-scored candidates show their latest score
   with "Scored N times for this role · latest shown".
5. **LLM text is untrusted.** It's rendered as plain text; never use
   `dangerouslySetInnerHTML` on evaluation fields.
6. **No auth.** Anything deployed publicly is open to anyone with the URL.
