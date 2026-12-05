import { useCallback, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { deleteEvaluation } from "../api/evaluations";
import { getCandidateRanking, getJob } from "../api/jobs";
import { getErrorInfo } from "../api/client";
import { useJobs } from "../context/JobsContext";
import { useAsync } from "../hooks/useAsync";
import { formatDate, formatScore, pluralize } from "../lib/format";
import { summarizeRequirements } from "../lib/requirements";
import { Avatar } from "../components/common/Avatar";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { Chip } from "../components/common/Chip";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorState } from "../components/common/ErrorState";
import { FitBadge } from "../components/common/FitBadge";
import { NotFoundState } from "../components/common/NotFoundState";
import { PageHeader } from "../components/common/PageHeader";
import { ScoreMeter } from "../components/common/ScoreMeter";
import { PageSkeleton, SkeletonRows } from "../components/common/Skeleton";
import table from "../components/common/Table.module.css";
import styles from "./CandidateRankingPage.module.css";

const PAGE_SIZE = 10;
const HIGHLIGHTED_RANKS = 3;

/**
 * Server-paginated ranking. Rank numbers and each row's evaluation count
 * come from the API, so only one page is ever loaded. The page number
 * lives in the URL (?page=2) so it survives refresh and back/forward.
 */
export function CandidateRankingPage() {
  const { jobId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshJobs } = useJobs();

  const requestedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const fetchJob = useCallback(() => getJob(jobId), [jobId]);
  const job = useAsync(fetchJob, [fetchJob]);
  const fetchRanking = useCallback(
    () => getCandidateRanking(jobId, { page, pageSize: PAGE_SIZE }),
    [jobId, page]
  );
  const ranking = useAsync(fetchRanking, [fetchRanking]);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const closeDelete = useCallback(() => {
    setPendingDelete(null);
    setDeleteError(null);
  }, []);

  const confirmDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteEvaluation(pendingDelete.evaluation_id);
      setPendingDelete(null);
      // Deleting the only row on the last page: step back a page.
      if (ranking.data.candidates.length === 1 && page > 1) {
        goToPage(page - 1);
      } else {
        ranking.refetch();
      }
      refreshJobs();
    } catch (err) {
      setDeleteError(getErrorInfo(err));
    } finally {
      setIsDeleting(false);
    }
  };

  function goToPage(next) {
    setSearchParams(next === 1 ? {} : { page: String(next) });
  }

  if (job.isLoading && !job.data) return <PageSkeleton rows={8} />;
  if (job.error?.status === 404 || ranking.error?.status === 404) return <NotFoundState />;
  if (job.error) {
    return (
      <Card>
        <ErrorState title="Couldn't load this job" error={job.error} onRetry={job.refetch} />
      </Card>
    );
  }

  const total = ranking.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = ranking.data?.candidates ?? [];
  const start = (page - 1) * PAGE_SIZE;

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Job descriptions", to: "/jobs" }, { label: job.data.title }]}
        eyebrow="Candidate ranking"
        title={job.data.title}
        subtitle={
          <>
            Created {formatDate(job.data.created_at)}
            {ranking.data && (
              <>
                {" "}
                · <strong className="mono">{total}</strong>{" "}
                {total === 1 ? "candidate" : "candidates"}, highest score first
              </>
            )}
          </>
        }
        actions={
          <Button icon="upload" to={`/jobs/${jobId}/upload`}>
            Upload resumes
          </Button>
        }
      />

      <RequirementsStrip structuredData={job.data.structured_data} />

      <Card
        flush
        title="All candidates"
        aside={
          <ul className={styles.legend} aria-label="Fit levels">
            <li>
              <span className={`${styles.legendDot} ${styles.strong}`} />
              Strong 7.5+
            </li>
            <li>
              <span className={`${styles.legendDot} ${styles.moderate}`} />
              Moderate 5.0–7.4
            </li>
            <li>
              <span className={`${styles.legendDot} ${styles.weak}`} />
              Weak under 5.0
            </li>
          </ul>
        }
      >
        {ranking.isLoading && !ranking.data && <SkeletonRows rows={8} />}
        {ranking.error && (
          <ErrorState
            title="Couldn't load the ranking"
            error={ranking.error}
            onRetry={ranking.refetch}
          />
        )}
        {ranking.data && page > totalPages && (
          <EmptyState
            icon="briefcase"
            title="This page is empty"
            description="The ranking is shorter than this page number."
            action={<Button onClick={() => goToPage(1)}>Go to the first page</Button>}
          />
        )}
        {!ranking.data || ranking.error || page > totalPages ? null : total === 0 ? (
          <EmptyState
            icon="userPlus"
            title="No candidates for this role yet"
            description="Upload PDF resumes to start a ranking."
            action={<Button to={`/jobs/${jobId}/upload`}>Upload resumes</Button>}
          />
        ) : (
          <>
            <div className={table.tableWrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={styles.rankCol}>Rank</th>
                    <th>Candidate</th>
                    <th>Score</th>
                    <th>Fit</th>
                    <th className={table.actionsCol}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const href = `/jobs/${jobId}/evaluations/${row.evaluation_id}`;
                    const timesEvaluated = row.evaluation_count ?? 1;
                    return (
                      <tr key={row.evaluation_id}>
                        <td className={styles.rankCol}>
                          <span
                            className={`${styles.rank} mono ${
                              row.rank <= HIGHLIGHTED_RANKS ? styles.rankTop : ""
                            }`}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <td>
                          <Link to={href} className={table.person}>
                            <Avatar name={row.name} size="sm" />
                            <span>
                              <span className={table.personName}>{row.name}</span>
                              {timesEvaluated > 1 && (
                                <span className={styles.repeat}>
                                  Scored {timesEvaluated} times for this role · latest shown
                                </span>
                              )}
                            </span>
                          </Link>
                        </td>
                        <td>
                          <span className={table.scoreCell}>
                            <span className="mono">{formatScore(row.score)}</span>
                            <ScoreMeter
                              score={row.score}
                              fitLevel={row.fit_level}
                              ticks
                              className={styles.meter}
                            />
                          </span>
                        </td>
                        <td>
                          <FitBadge fitLevel={row.fit_level} />
                        </td>
                        <td className={table.actionsCol}>
                          <span className={table.actions}>
                            <Button variant="secondary" size="sm" to={href}>
                              View
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              iconOnly
                              icon="trash"
                              aria-label={`Delete evaluation for ${row.name}`}
                              onClick={() => setPendingDelete(row)}
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <footer className={styles.footer}>
              <span className={styles.showing}>
                Showing{" "}
                <span className="mono">
                  {start + 1}–{start + rows.length}
                </span>{" "}
                of <span className="mono">{total}</span>
              </span>
              {totalPages > 1 && (
                <Pagination page={page} totalPages={totalPages} onChange={goToPage} />
              )}
            </footer>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this evaluation?"
        busy={isDeleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDelete}
      >
        {pendingDelete && (
          <p>
            <strong>{pendingDelete.name}</strong> will be removed from the{" "}
            <strong>{job.data.title}</strong> ranking, including any earlier scores for this role.
            The candidate record stays. This can't be undone.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function RequirementsStrip({ structuredData }) {
  const summary = summarizeRequirements(structuredData);
  const facts = [
    ["Experience", summary.experience],
    ["Education", summary.education],
    ["Domain", summary.domain],
  ].filter(([, value]) => value);

  if (summary.requiredSkills.length === 0 && facts.length === 0) return null;

  return (
    <section className={styles.requirements} aria-label="Role requirements">
      {summary.requiredSkills.length > 0 && (
        <div className={styles.requiredSkills}>
          <span className={styles.requiresLabel}>Requires</span>
          {summary.requiredSkills.map((skill) => (
            <Chip key={skill} variant="dark" size="sm">
              {skill}
            </Chip>
          ))}
        </div>
      )}
      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt> <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Numbered pagination; collapses to a window with ellipses past 7 pages. */
function Pagination({ page, totalPages, onChange }) {
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i += 1) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("start-gap");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i += 1) pages.push(i);
    if (page < totalPages - 2) pages.push("end-gap");
    pages.push(totalPages);
  }

  return (
    <nav className={styles.pagination} aria-label="Pagination">
      <Button
        variant="secondary"
        iconOnly
        icon="chevronLeft"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      />
      {pages.map((item) =>
        typeof item === "number" ? (
          <button
            key={item}
            type="button"
            className={`${styles.pageButton} mono ${item === page ? styles.pageCurrent : ""}`}
            aria-current={item === page ? "page" : undefined}
            onClick={() => onChange(item)}
          >
            {item}
          </button>
        ) : (
          <span key={item} className={styles.gap} aria-hidden="true">
            …
          </span>
        )
      )}
      <Button
        variant="secondary"
        iconOnly
        icon="chevronRight"
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      />
    </nav>
  );
}
