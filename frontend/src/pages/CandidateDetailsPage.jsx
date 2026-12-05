import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { deleteEvaluation, getEvaluation } from "../api/evaluations";
import { getJob } from "../api/jobs";
import { getErrorInfo } from "../api/client";
import { useJobs } from "../context/JobsContext";
import { useAsync } from "../hooks/useAsync";
import { formatDateTime } from "../lib/format";
import { SCORE_COMPONENTS, fitExplanation } from "../lib/scoring";
import { Avatar } from "../components/common/Avatar";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { Chip, ChipList } from "../components/common/Chip";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { ErrorState } from "../components/common/ErrorState";
import { FitBadge } from "../components/common/FitBadge";
import { Icon } from "../components/common/Icon";
import { NotFoundState } from "../components/common/NotFoundState";
import { PageHeader } from "../components/common/PageHeader";
import { PageSkeleton } from "../components/common/Skeleton";
import { ScoreRing } from "../components/evaluation/ScoreRing";
import styles from "./CandidateDetailsPage.module.css";

export function CandidateDetailsPage() {
  const { jobId, evaluationId } = useParams();
  const navigate = useNavigate();
  const { refreshJobs } = useJobs();

  const fetchAll = useCallback(async () => {
    const evaluation = await getEvaluation(evaluationId);
    // The job's preferred-skill count is context, not the evaluation
    // itself, so a failure there shouldn't hide the page.
    const job = await getJob(evaluation.job_id).catch(() => null);
    return { evaluation, job };
  }, [evaluationId]);
  const { data, error, isLoading, refetch } = useAsync(fetchAll, [fetchAll]);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const closeDelete = useCallback(() => {
    setConfirmOpen(false);
    setDeleteError(null);
  }, []);

  const rankingPath = `/jobs/${data?.evaluation.job_id ?? jobId}/ranking`;

  const confirmDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteEvaluation(evaluationId);
      refreshJobs();
      navigate(rankingPath, { replace: true });
    } catch (err) {
      setDeleteError(getErrorInfo(err));
      setIsDeleting(false);
    }
  };

  if (isLoading) return <PageSkeleton rows={4} />;
  if (error?.status === 404 || error?.status === 422) return <NotFoundState />;
  if (error) {
    return (
      <Card>
        <ErrorState title="Couldn't load this evaluation" error={error} onRetry={refetch} />
      </Card>
    );
  }

  const { evaluation, job } = data;
  const requiredTotal =
    evaluation.matched_skills.length + evaluation.missing_required_skills.length;
  const preferredTotal = job?.structured_data?.preferred_skills?.length ?? null;

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Job descriptions", to: "/jobs" },
          { label: evaluation.job_title, to: rankingPath },
          { label: evaluation.candidate_name },
        ]}
        leading={<Avatar name={evaluation.candidate_name} size="lg" />}
        title={evaluation.candidate_name}
        titleAside={
          evaluation.rank != null && (
            <span className={`${styles.rankBadge} mono`}>
              #{evaluation.rank} of {evaluation.rank_total}
            </span>
          )
        }
        subtitle={
          <>
            Evaluated for <Link to={rankingPath}>{evaluation.job_title}</Link> ·{" "}
            {formatDateTime(evaluation.created_at)}
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon="chevronLeft" to={rankingPath}>
              Ranking
            </Button>
            <Button variant="danger" icon="trash" onClick={() => setConfirmOpen(true)}>
              Delete evaluation
            </Button>
          </>
        }
      />

      <div className={styles.topGrid}>
        <Card bodyClassName={styles.scoreCard}>
          <ScoreRing score={evaluation.score} fitLevel={evaluation.fit_level} />
          <div className={styles.scoreText}>
            <FitBadge fitLevel={evaluation.fit_level} size="lg" />
            <p>{fitExplanation(evaluation.fit_level)}</p>
          </div>
        </Card>

        <section className={styles.recommendation}>
          <header className={styles.recommendationHeader}>
            <h2 className={styles.recommendationLabel}>Recommendation</h2>
            <span className={styles.aiTag}>
              <Icon name="sparkle" size={14} />
              AI-written
            </span>
          </header>
          <p className={styles.recommendationText}>
            {evaluation.recommendation || "No recommendation was written for this candidate."}
          </p>
        </section>
      </div>

      <div className={styles.midGrid}>
        <Card title="Score breakdown" subtitle="Five signals, weighted. Calculated by rules, not AI.">
          <ul className={styles.breakdown}>
            {SCORE_COMPONENTS.map((component) => {
              const value = evaluation.score_breakdown[component.key] ?? 0;
              const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
              return (
                <li key={component.key}>
                  <div className={styles.breakdownLabel}>
                    <span>
                      <strong>{component.label}</strong>
                      <span className={styles.weight}>
                        weight {Math.round(component.weight * 100)}%
                      </span>
                    </span>
                    <span className="mono">{percent}%</span>
                  </div>
                  <div
                    className={styles.bar}
                    role="progressbar"
                    aria-label={component.label}
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span style={{ width: `${percent}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Skills" subtitle="Compared with the job's requirements">
          <SkillGroup
            title="Required, matched"
            count={requiredTotal > 0 ? `${evaluation.matched_skills.length} / ${requiredTotal}` : null}
            skills={evaluation.matched_skills}
            variant="matched"
            emptyText={requiredTotal === 0 ? "The job lists no required skills." : "None matched."}
          />
          <SkillGroup
            title="Required, missing"
            count={evaluation.missing_required_skills.length}
            skills={evaluation.missing_required_skills}
            variant="missing"
            emptyText="Nothing missing."
          />
          <SkillGroup
            title="Nice to have, matched"
            count={
              preferredTotal === 0
                ? null
                : preferredTotal != null
                  ? `${evaluation.matched_preferred_skills.length} / ${preferredTotal}`
                  : evaluation.matched_preferred_skills.length
            }
            skills={evaluation.matched_preferred_skills}
            variant="preferred"
            emptyText={preferredTotal === 0 ? "The job lists no nice-to-haves." : "None matched."}
          />
        </Card>
      </div>

      <section className={styles.assessment} aria-labelledby="assessment-title">
        <header className={styles.assessmentHeader}>
          <h2 id="assessment-title" className={styles.assessmentTitle}>
            Assessment
          </h2>
          <p className={styles.assessmentNote}>
            Written by AI from the resume. Check key claims before deciding.
          </p>
        </header>
        <div className={styles.assessmentGrid}>
          <AssessmentCard
            icon="arrowUpRight"
            tone="strong"
            title="Strengths"
            items={evaluation.strengths}
            emptyText="No notable strengths identified."
          />
          <AssessmentCard
            icon="briefcase"
            tone="blue"
            title="Relevant experience"
            items={evaluation.relevant_experience}
            emptyText="No directly relevant experience identified."
          />
          <AssessmentCard
            icon="alertTriangle"
            tone="moderate"
            title="Concerns"
            items={evaluation.concerns}
            emptyText="No concerns identified."
          />
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this evaluation?"
        busy={isDeleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDelete}
      >
        <p>
          <strong>{evaluation.candidate_name}</strong>'s evaluation for{" "}
          <strong>{evaluation.job_title}</strong>, including any earlier scores for this role, will be
          removed and you'll go back to the ranking.
          The candidate record stays. This can't be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function SkillGroup({ title, count, skills, variant, emptyText }) {
  return (
    <div className={styles.skillGroup}>
      <h3 className={styles.skillTitle}>
        {title}{" "}
        {count != null && <span className={`${styles.skillCount} mono`}>{count}</span>}
      </h3>
      {skills.length > 0 ? (
        <ChipList>
          {skills.map((skill) => (
            <Chip key={skill} variant={variant}>
              {skill}
            </Chip>
          ))}
        </ChipList>
      ) : (
        <p className={styles.muted}>{emptyText}</p>
      )}
    </div>
  );
}

function AssessmentCard({ icon, tone, title, items, emptyText }) {
  return (
    <article className={styles.assessmentCard}>
      <header className={styles.assessmentCardHeader}>
        <span className={`${styles.assessmentIcon} ${styles[tone]}`}>
          <Icon name={icon} size={18} />
        </span>
        <h3>{title}</h3>
      </header>
      {items.length > 0 ? (
        <ul className={styles.bullets}>
          {items.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{emptyText}</p>
      )}
    </article>
  );
}
