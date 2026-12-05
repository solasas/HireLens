import { useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { getEvaluation } from "../api/evaluations";
import { getJob } from "../api/jobs";
import { useAsync } from "../hooks/useAsync";
import { formatRelative, formatScore, pluralize } from "../lib/format";
import { FIT } from "../lib/scoring";
import { Avatar } from "../components/common/Avatar";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { Chip, ChipList } from "../components/common/Chip";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorState } from "../components/common/ErrorState";
import { FitBadge } from "../components/common/FitBadge";
import { Icon } from "../components/common/Icon";
import { NotFoundState } from "../components/common/NotFoundState";
import { PageHeader } from "../components/common/PageHeader";
import { PageSkeleton } from "../components/common/Skeleton";
import styles from "./EvaluationResultsPage.module.css";

/**
 * The batch that was just scored. Evaluation ids travel in the URL
 * (?ids=a,b,c), so the page survives a refresh and can be shared.
 */
export function EvaluationResultsPage() {
  const { jobId } = useParams();
  const [searchParams] = useSearchParams();
  const idsParam = searchParams.get("ids") ?? "";
  const evaluationIds = useMemo(
    () => [...new Set(idsParam.split(",").map((id) => id.trim()).filter(Boolean))],
    [idsParam]
  );

  const fetchAll = useCallback(async () => {
    const [job, evaluations] = await Promise.all([
      getJob(jobId),
      Promise.all(evaluationIds.map((id) => getEvaluation(id))),
    ]);
    return { job, evaluations };
  }, [jobId, evaluationIds]);

  const { data, error, isLoading, refetch } = useAsync(fetchAll, [fetchAll]);

  if (evaluationIds.length === 0) {
    return (
      <Card>
        <EmptyState
          icon="briefcase"
          title="No results to show"
          description="This page shows the resumes you just scored. Open the ranking to see every candidate for this role."
          action={
            <Button to={`/jobs/${jobId}/ranking`} iconRight="arrowRight">
              Open full ranking
            </Button>
          }
        />
      </Card>
    );
  }

  if (isLoading) return <PageSkeleton rows={3} />;
  if (error?.status === 404) return <NotFoundState />;
  if (error) {
    return (
      <Card>
        <ErrorState title="Couldn't load these results" error={error} onRetry={refetch} />
      </Card>
    );
  }

  const { job, evaluations } = data;
  const sorted = [...evaluations].sort((a, b) => b.score - a.score);
  const average = sorted.reduce((sum, item) => sum + item.score, 0) / sorted.length;
  const countFit = (fit) => sorted.filter((item) => item.fit_level === fit).length;
  const latest = sorted.reduce(
    (max, item) => (item.created_at > max ? item.created_at : max),
    sorted[0].created_at
  );

  const stats = [
    { label: "Top score", value: formatScore(sorted[0].score) },
    { label: "Batch average", value: formatScore(average) },
    { label: "Strong fit", value: countFit(FIT.STRONG), tone: "strong" },
    { label: "Moderate fit", value: countFit(FIT.MODERATE), tone: "moderate" },
    { label: "Weak fit", value: countFit(FIT.WEAK), tone: "weak" },
  ];

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Job descriptions", to: "/jobs" },
          { label: job.title, to: `/jobs/${jobId}/ranking` },
          { label: "Batch results" },
        ]}
        eyebrow={
          <span className={styles.complete}>
            <Icon name="check" size={16} strokeWidth={2.5} />
            Scoring complete
          </span>
        }
        title={`${pluralize(sorted.length, "candidate")} scored`}
        subtitle={`For ${job.title} · ${formatRelative(latest)}. Ranked here by score.`}
        actions={
          <>
            <Button variant="secondary" to={`/jobs/${jobId}/upload`}>
              Upload more
            </Button>
            <Button to={`/jobs/${jobId}/ranking`} iconRight="arrowRight">
              Open full ranking
            </Button>
          </>
        }
      />

      <dl className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <dt>{stat.label}</dt>
            <dd
              className={`mono ${stat.tone && stat.value !== 0 ? styles[stat.tone] : ""} ${
                stat.value === 0 ? styles.zero : ""
              }`}
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className={styles.cards}>
        {sorted.map((evaluation) => (
          <ResultCard
            key={evaluation.evaluation_id}
            evaluation={evaluation}
            rank={evaluation.rank}
            total={evaluation.rank_total}
            href={`/jobs/${jobId}/evaluations/${evaluation.evaluation_id}`}
          />
        ))}
      </div>
    </div>
  );
}

function ResultCard({ evaluation, rank, total, href }) {
  const requiredTotal =
    evaluation.matched_skills.length + evaluation.missing_required_skills.length;

  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <Avatar name={evaluation.candidate_name} />
        <div>
          <h2 className={styles.name}>{evaluation.candidate_name}</h2>
          {rank != null && (
            <p className={styles.rank}>
              Rank <strong>#{rank}</strong> of {total} for this role
            </p>
          )}
        </div>
      </header>

      <div className={styles.scoreBox}>
        <p className={styles.score}>
          <span className="mono">{formatScore(evaluation.score)}</span>
          <span className={`${styles.outOf} mono`}>/ 10</span>
        </p>
        <FitBadge fitLevel={evaluation.fit_level} />
      </div>

      <div>
        <h3 className={styles.skillsTitle}>
          {requiredTotal > 0
            ? `Required skills · ${evaluation.matched_skills.length} of ${requiredTotal} matched`
            : "No required skills listed for this role"}
        </h3>
        {requiredTotal > 0 && (
          <ChipList>
            {evaluation.matched_skills.map((skill) => (
              <Chip key={`m-${skill}`} variant="matched" size="sm">
                {skill}
              </Chip>
            ))}
            {evaluation.missing_required_skills.map((skill) => (
              <Chip key={`x-${skill}`} variant="missing" size="sm">
                {skill}
              </Chip>
            ))}
          </ChipList>
        )}
      </div>

      {evaluation.recommendation && <p className={styles.recommendation}>{evaluation.recommendation}</p>}

      <Button variant="secondary" block to={href} iconRight="arrowRight" className={styles.view}>
        View full evaluation
      </Button>
    </article>
  );
}
