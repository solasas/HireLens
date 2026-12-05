import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createJob } from "../api/jobs";
import { getErrorInfo } from "../api/client";
import { useJobs } from "../context/JobsContext";
import { formatDate, pluralize } from "../lib/format";
import { Alert } from "../components/common/Alert";
import { Button } from "../components/common/Button";
import { Card } from "../components/common/Card";
import { Chip, ChipList } from "../components/common/Chip";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorState } from "../components/common/ErrorState";
import { Icon } from "../components/common/Icon";
import { PageHeader } from "../components/common/PageHeader";
import { SkeletonRows } from "../components/common/Skeleton";
import styles from "./JobDescriptionPage.module.css";

const MAX_LENGTH = 20000;
const EXTRACTED_FIELDS = [
  "Job title",
  "Required skills",
  "Preferred skills",
  "Years of experience",
  "Education",
  "Responsibilities",
  "Domains",
];

const numberFormat = new Intl.NumberFormat("en-GB");

export function JobDescriptionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { jobs, error: jobsError, isLoading: jobsLoading, refreshJobs } = useJobs();
  const textareaRef = useRef(null);

  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (location.hash === "#new") textareaRef.current?.focus();
  }, [location.hash]);

  const isTooLong = text.length > MAX_LENGTH;
  const visibleFieldError = isTooLong
    ? `Keep the description under ${numberFormat.format(MAX_LENGTH)} characters.`
    : fieldError;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || isTooLong) return;
    if (!text.trim()) {
      setFieldError("Add the job description text before saving.");
      textareaRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setFieldError(null);
    setSubmitError(null);
    try {
      const job = await createJob(text);
      refreshJobs();
      navigate(`/jobs/${job.job_id}/upload`);
    } catch (err) {
      const info = getErrorInfo(err);
      if (info.fieldErrors.length > 0) {
        setFieldError(info.message);
      } else {
        setSubmitError(info);
      }
      setIsSubmitting(false);
    }
  };

  const handleClear = () => {
    setText("");
    setFieldError(null);
    setSubmitError(null);
    textareaRef.current?.focus();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Hiring"
        title="Job descriptions"
        subtitle="Add a role once, then score as many resumes against it as you need."
      />

      <div className={styles.grid}>
        <Card
          title="New job description"
          subtitle="Paste the whole posting, including responsibilities and requirements. The more detail, the sharper the scoring."
        >
          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="job-text" className={styles.label}>
              Job description
            </label>
            <textarea
              id="job-text"
              ref={textareaRef}
              className={`${styles.textarea} ${visibleFieldError ? styles.invalid : ""}`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder="Paste the role summary, responsibilities, requirements and nice-to-haves…"
              disabled={isSubmitting}
              aria-invalid={Boolean(visibleFieldError)}
              aria-describedby="job-text-help job-text-error"
            />
            <div className={styles.helpRow} id="job-text-help">
              <span>Up to 20,000 characters. Formatting is ignored.</span>
              <span className={`mono ${isTooLong ? styles.overLimit : ""}`}>
                {numberFormat.format(text.length)} / {numberFormat.format(MAX_LENGTH)}
              </span>
            </div>
            {visibleFieldError && (
              <p className={styles.fieldError} id="job-text-error" role="alert">
                <Icon name="alertCircle" size={16} />
                {visibleFieldError}
              </p>
            )}

            {submitError && (
              <Alert tone="danger" title={submitError.title} className={styles.submitError}>
                {submitError.message}
              </Alert>
            )}

            <div className={styles.formActions}>
              <Button type="submit" disabled={text.length === 0 || isTooLong || isSubmitting}>
                {isSubmitting ? "Analyzing…" : "Analyze and save"}
              </Button>
              <Button variant="secondary" onClick={handleClear} disabled={isSubmitting || !text}>
                Clear
              </Button>
              {isSubmitting && (
                <span className={styles.progressNote} role="status">
                  Reading the posting. This takes a few seconds.
                </span>
              )}
            </div>
          </form>

          <div className={styles.extract}>
            <h3 className={styles.extractTitle}>What we extract</h3>
            <ChipList>
              {EXTRACTED_FIELDS.map((field) => (
                <Chip key={field} variant="muted" size="sm">
                  {field}
                </Chip>
              ))}
            </ChipList>
          </div>
        </Card>

        <Card
          flush
          title="Your jobs"
          subtitle="Newest first"
          aside={
            jobs && jobs.length > 0 ? (
              <span className={`${styles.countPill} mono`}>{pluralize(jobs.length, "role")}</span>
            ) : null
          }
        >
          {jobsLoading && <SkeletonRows rows={4} />}
          {!jobsLoading && jobsError && !jobs && (
            <ErrorState title="Couldn't load your jobs" error={jobsError} onRetry={refreshJobs} />
          )}
          {!jobsLoading && jobs?.length === 0 && (
            <EmptyState
              icon="briefcase"
              title="No jobs yet"
              description="Add your first job description to start scoring candidates."
            />
          )}
          {jobs?.length > 0 && (
            <ul className={styles.jobList}>
              {jobs.map((job) => (
                <li key={job.job_id} className={styles.jobItem}>
                  <span className={styles.jobIcon}>
                    <Icon name="briefcase" size={20} />
                  </span>
                  <div className={styles.jobText}>
                    <h3 className={styles.jobTitle}>{job.title}</h3>
                    <p className={styles.jobMeta}>
                      Created {formatDate(job.created_at)} ·{" "}
                      {pluralize(job.candidate_count, "evaluation")}
                    </p>
                  </div>
                  <div className={styles.jobActions}>
                    <Button variant="secondary" icon="upload" to={`/jobs/${job.job_id}/upload`}>
                      Upload resumes
                    </Button>
                    {job.candidate_count > 0 && (
                      <Button variant="secondary" to={`/jobs/${job.job_id}/ranking`}>
                        View ranking
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
