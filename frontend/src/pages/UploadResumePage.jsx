import { useCallback, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { evaluateCandidates, getJob } from "../api/jobs";
import { getErrorInfo } from "../api/client";
import { useJobEvaluationCount, useJobs } from "../context/JobsContext";
import { useAsync } from "../hooks/useAsync";
import { fileKey, validateResumeFile } from "../lib/files";
import { pluralize } from "../lib/format";
import { Alert } from "../components/common/Alert";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { ErrorState } from "../components/common/ErrorState";
import { Icon } from "../components/common/Icon";
import { NotFoundState } from "../components/common/NotFoundState";
import { PageHeader } from "../components/common/PageHeader";
import { PageSkeleton } from "../components/common/Skeleton";
import { RoleRequirements } from "../components/evaluation/RoleRequirements";
import { ScoreComposition } from "../components/evaluation/ScoreComposition";
import { FileDropzone } from "../components/upload/FileDropzone";
import { FileList } from "../components/upload/FileList";
import styles from "./UploadResumePage.module.css";

const STEPS = ["Choose files", "Upload", "Score"];

/** phase: "choosing" | "uploading" | "scoring" | "failed" */
function activeStepFor(phase) {
  if (phase === "uploading") return 1;
  if (phase === "scoring") return 2;
  return 0;
}

export function UploadResumePage() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const { refreshJobs } = useJobs();
  const evaluationCount = useJobEvaluationCount(jobId);
  const fileListRef = useRef(null);

  const fetchJob = useCallback(() => getJob(jobId), [jobId]);
  const { data: job, error: jobError, isLoading, refetch } = useAsync(fetchJob, [jobId]);

  const [entries, setEntries] = useState([]);
  const [phase, setPhase] = useState("choosing");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [batchError, setBatchError] = useState(null);

  const isBusy = phase === "uploading" || phase === "scoring";
  const flagged = entries.filter((entry) => entry.issue);
  const readyCount = entries.length - flagged.length;
  const canScore = readyCount > 0 && flagged.length === 0 && !isBusy;

  const addFiles = (files) => {
    setBatchError(null);
    setPhase("choosing");
    setEntries((current) => {
      const seen = new Set(current.map((entry) => entry.id));
      const added = files
        .map((file) => ({ id: fileKey(file), file, issue: validateResumeFile(file) }))
        .filter((entry) => !seen.has(entry.id) && seen.add(entry.id));
      return [...current, ...added];
    });
  };

  const removeFile = (id) => setEntries((current) => current.filter((entry) => entry.id !== id));

  const handleScore = async () => {
    if (!canScore) return;
    setBatchError(null);
    setPhase("uploading");
    setUploadProgress(0);
    try {
      const result = await evaluateCandidates(
        jobId,
        entries.map((entry) => entry.file),
        (event) => {
          if (!event.total) return;
          const percent = Math.round((event.loaded / event.total) * 100);
          setUploadProgress(percent);
          if (percent >= 100) setPhase("scoring");
        }
      );
      refreshJobs();
      navigate(`/jobs/${jobId}/results?ids=${result.evaluation_ids.join(",")}`);
    } catch (err) {
      const info = getErrorInfo(err);
      setBatchError(info);
      setPhase("failed");
      // The server names the file that sank the batch: flag it so it has
      // to be removed before trying again.
      if (info.fileName) {
        setEntries((current) =>
          current.map((entry) =>
            entry.file.name === info.fileName
              ? {
                  ...entry,
                  issue: {
                    code: "server",
                    label: "Couldn't be read",
                    detail: "The server couldn't read this file",
                    reason: "file the server couldn't read",
                  },
                }
              : entry
          )
        );
      }
    }
  };

  const reviewFiles = () => {
    setBatchError(null);
    setPhase("choosing");
    fileListRef.current?.focus();
    fileListRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (isLoading) return <PageSkeleton />;
  if (jobError?.status === 404) return <NotFoundState />;
  if (jobError) {
    return (
      <Card>
        <ErrorState title="Couldn't load this job" error={jobError} onRetry={refetch} />
      </Card>
    );
  }

  const activeStep = activeStepFor(phase);
  const firstIssue = flagged[0]?.issue;

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Job descriptions", to: "/jobs" }, { label: job.title }]}
        title="Upload resumes"
        subtitle={
          <>
            Each resume is scored against <strong>{job.title}</strong>.
          </>
        }
        actions={
          evaluationCount > 0 && (
            <Button variant="secondary" to={`/jobs/${jobId}/ranking`}>
              View ranking <span className={`${styles.countBadge} mono`}>{evaluationCount}</span>
            </Button>
          )
        }
      />

      <div className={styles.grid}>
        <Card className={styles.main} flush>
          <ol className={styles.stepper} aria-label="Progress">
            {STEPS.map((label, index) => {
              const state = index < activeStep ? "done" : index === activeStep ? "current" : "todo";
              return (
                <li
                  key={label}
                  className={`${styles.step} ${styles[state]}`}
                  aria-current={state === "current" ? "step" : undefined}
                >
                  <span className={styles.stepBadge}>
                    {state === "done" ? <Icon name="check" size={14} strokeWidth={2.5} /> : index + 1}
                  </span>
                  <span className={styles.stepLabel}>{label}</span>
                </li>
              );
            })}
          </ol>

          <div className={styles.body}>
            <FileDropzone onAddFiles={addFiles} disabled={isBusy} />

            {entries.length > 0 && (
              <FileList
                ref={fileListRef}
                entries={entries}
                onRemove={removeFile}
                onClear={() => setEntries([])}
                disabled={isBusy}
              />
            )}

            {flagged.length > 0 && !isBusy && (
              <Alert
                tone="warning"
                title={`Remove the flagged ${flagged.length === 1 ? "file" : "files"} to continue.`}
              >
                Resumes are scored as one batch, so a single {firstIssue.reason} would cause the
                whole batch to fail.
              </Alert>
            )}

            {isBusy && (
              <div className={styles.progress} role="status" aria-live="polite">
                <div className={styles.progressText}>
                  <span>
                    {phase === "uploading"
                      ? `Uploading ${pluralize(readyCount, "resume")}…`
                      : `Scoring ${pluralize(readyCount, "resume")}…`}
                  </span>
                  {phase === "uploading" && <span className="mono">{uploadProgress}%</span>}
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={`${styles.progressFill} ${phase === "scoring" ? styles.indeterminate : ""}`}
                    style={phase === "uploading" ? { width: `${uploadProgress}%` } : undefined}
                  />
                </div>
                {phase === "scoring" && (
                  <p className={styles.progressNote}>
                    Each resume is read, scored and written up. This can take a minute, so keep this
                    tab open.
                  </p>
                )}
              </div>
            )}

            {batchError && (
              <Alert
                tone="danger"
                title={batchError.title}
                actions={
                  <>
                    {!batchError.fileName && (
                      <Button variant="dangerSolid" onClick={handleScore}>
                        Try again
                      </Button>
                    )}
                    <Button variant="secondary" onClick={reviewFiles}>
                      Review files
                    </Button>
                  </>
                }
              >
                {batchError.fileName ? (
                  <>
                    <strong>{batchError.fileName}:</strong> {batchError.message}
                  </>
                ) : (
                  batchError.message
                )}
              </Alert>
            )}
          </div>

          <footer className={styles.footer}>
            <p className={styles.footerNote}>
              <Icon name="info" size={16} />
              If any file can't be read, nothing in the batch is saved, so check them before you
              start.
            </p>
            <Button onClick={handleScore} disabled={!canScore}>
              {phase === "uploading"
                ? "Uploading…"
                : phase === "scoring"
                  ? "Scoring…"
                  : `Score ${readyCount > 0 ? pluralize(readyCount, "resume") : "resumes"}`}
            </Button>
          </footer>
        </Card>

        <aside className={styles.aside}>
          <RoleRequirements structuredData={job.structured_data} />
          <ScoreComposition />
          <div className={styles.tips}>
            <p>
              <strong>Scanned resumes can't be read.</strong> Export from Word or Google Docs so the
              text is selectable.
            </p>
            <p>
              <strong>Same email, same person.</strong> Uploading someone again replaces their
              score for this role.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
