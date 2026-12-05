import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { getDashboardStats } from "../api/dashboard";
import { deleteEvaluation } from "../api/evaluations";
import { getErrorInfo } from "../api/client";
import { useJobs } from "../context/JobsContext";
import { useAsync } from "../hooks/useAsync";
import { formatRelative, formatScore } from "../lib/format";
import {
  MODERATE_FIT_THRESHOLD,
  SCORE_MAX,
  SCORE_MIN,
  STRONG_FIT_THRESHOLD,
  scorePercent,
} from "../lib/scoring";
import { Avatar } from "../components/common/Avatar";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorState } from "../components/common/ErrorState";
import { FitBadge } from "../components/common/FitBadge";
import { Icon } from "../components/common/Icon";
import { PageHeader } from "../components/common/PageHeader";
import { ScoreMeter } from "../components/common/ScoreMeter";
import { SkeletonBar, SkeletonRows } from "../components/common/Skeleton";
import table from "../components/common/Table.module.css";
import styles from "./DashboardPage.module.css";

const ONBOARDING_KEY = "hirelens.onboardingDismissed";

const STEPS = [
  {
    title: "Describe the role",
    text: "Paste a job description. Required skills, experience and education are extracted automatically.",
  },
  {
    title: "Upload resumes",
    text: "Drop in PDF resumes. Each one is parsed and scored against the role.",
  },
  {
    title: "Compare candidates",
    text: "Review a ranked shortlist with a score breakdown and a written assessment.",
  },
];

export function DashboardPage() {
  const { data, error, isLoading, refetch } = useAsync(getDashboardStats, []);
  const { refreshJobs } = useJobs();
  const [showOnboarding, setShowOnboarding] = useState(
    () => localStorage.getItem(ONBOARDING_KEY) !== "1"
  );
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const dismissOnboarding = () => {
    localStorage.setItem(ONBOARDING_KEY, "1");
    setShowOnboarding(false);
  };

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
      refetch();
      refreshJobs();
    } catch (err) {
      setDeleteError(getErrorInfo(err));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        subtitle="How every candidate stacks up across your open roles."
        actions={
          <>
            <Button variant="secondary" to="/jobs">
              All job descriptions
            </Button>
            <Button icon="plus" to="/jobs#new">
              New job description
            </Button>
          </>
        }
      />

      {showOnboarding && (
        <section className={styles.onboarding} aria-label="How HireLens works">
          <button
            type="button"
            className={styles.dismiss}
            onClick={dismissOnboarding}
            aria-label="Dismiss"
          >
            <Icon name="x" size={18} />
          </button>
          <ol className={styles.steps}>
            {STEPS.map((step, index) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepNumber}>{index + 1}</span>
                <div>
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                  <p className={styles.stepText}>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {error && !isLoading ? (
        <Card>
          <ErrorState title="Couldn't load the dashboard" error={error} onRetry={refetch} />
        </Card>
      ) : (
        <>
          <div className={styles.stats}>
            <StatCard
              label="Candidates"
              icon="users"
              isLoading={isLoading}
              value={data?.candidate_count}
              hint="Unique people across all jobs, matched by email"
            />
            <StatCard
              label="Average score"
              icon="barChart"
              isLoading={isLoading}
              value={data?.average_score != null ? formatScore(data.average_score) : "—"}
              suffix={data?.average_score != null ? "/ 10" : null}
            >
              <ScoreGauge score={data?.average_score} />
            </StatCard>
            <StatCard
              label="Strong matches"
              icon="target"
              iconTone="strong"
              isLoading={isLoading}
              value={data?.strong_match_count}
              hint={`Evaluations scoring ${STRONG_FIT_THRESHOLD} or higher`}
            />
          </div>

          <Card
            flush
            title="Recent evaluations"
            subtitle="The latest 10 across every job, newest first"
            aside={
              <Link to="/jobs" className={styles.headerLink}>
                Open a ranking <Icon name="chevronRight" size={16} />
              </Link>
            }
          >
            {isLoading && <SkeletonRows rows={5} />}
            {!isLoading && data?.recent_evaluations.length === 0 && (
              <EmptyState
                icon="briefcase"
                title="No evaluations yet"
                description="Create a job description and score resumes against it to see results here."
                action={
                  <Button icon="plus" to="/jobs#new">
                    New job description
                  </Button>
                }
              />
            )}
            {!isLoading && data?.recent_evaluations.length > 0 && (
              <RecentTable rows={data.recent_evaluations} onDelete={setPendingDelete} />
            )}
          </Card>
        </>
      )}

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
            <strong>{pendingDelete.candidate_name}</strong>'s evaluation for{" "}
            <strong>{pendingDelete.job_title}</strong> will be removed. The candidate record stays.
            This can't be undone.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function StatCard({ label, icon, iconTone, value, suffix, hint, isLoading, children }) {
  return (
    <section className={styles.stat}>
      <div className={styles.statHeader}>
        <h2 className={styles.statLabel}>{label}</h2>
        <span className={`${styles.statIcon} ${iconTone ? styles[iconTone] : ""}`}>
          <Icon name={icon} size={20} />
        </span>
      </div>
      {isLoading ? (
        <SkeletonBar width={80} height={40} className={styles.statSkeleton} />
      ) : (
        <p className={styles.statValue}>
          <span className="mono">{value}</span>
          {suffix && <span className={`${styles.statSuffix} mono`}>{suffix}</span>}
        </p>
      )}
      {hint && <p className={styles.statHint}>{hint}</p>}
      {!isLoading && children}
    </section>
  );
}

const WEAK_SPAN = MODERATE_FIT_THRESHOLD - SCORE_MIN;
const MODERATE_SPAN = STRONG_FIT_THRESHOLD - MODERATE_FIT_THRESHOLD;
const STRONG_SPAN = SCORE_MAX - STRONG_FIT_THRESHOLD;

function ScoreGauge({ score }) {
  return (
    <div className={styles.gauge}>
      <div className={styles.gaugeTrack} aria-hidden="true">
        <span className={styles.gaugeWeak} style={{ flexGrow: WEAK_SPAN }} />
        <span className={styles.gaugeModerate} style={{ flexGrow: MODERATE_SPAN }} />
        <span className={styles.gaugeStrong} style={{ flexGrow: STRONG_SPAN }} />
        {score != null && (
          <span className={styles.gaugeMarker} style={{ left: `${scorePercent(score)}%` }} />
        )}
      </div>
      <div className={styles.gaugeLabels}>
        <span>Weak</span>
        <span>Moderate</span>
        <span>Strong</span>
      </div>
    </div>
  );
}

function RecentTable({ rows, onDelete }) {
  return (
    <div className={table.tableWrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Role</th>
            <th>Score</th>
            <th>Fit</th>
            <th>Evaluated</th>
            <th className={table.actionsCol}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const href = `/jobs/${row.job_id}/evaluations/${row.evaluation_id}`;
            return (
              <tr key={row.evaluation_id}>
                <td>
                  <Link to={href} className={table.person}>
                    <Avatar name={row.candidate_name} size="sm" />
                    <span className={table.personName}>{row.candidate_name}</span>
                  </Link>
                </td>
                <td className={table.role}>{row.job_title}</td>
                <td>
                  <span className={table.scoreCell}>
                    <span className="mono">{formatScore(row.score)}</span>
                    <ScoreMeter score={row.score} fitLevel={row.fit_level} />
                  </span>
                </td>
                <td>
                  <FitBadge fitLevel={row.fit_level} />
                </td>
                <td className={table.muted}>
                  <time dateTime={row.created_at}>{formatRelative(row.created_at)}</time>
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
                      aria-label={`Delete evaluation for ${row.candidate_name}`}
                      onClick={() => onDelete(row)}
                    />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
