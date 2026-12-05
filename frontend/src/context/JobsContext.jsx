import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { listJobs } from "../api/jobs";
import { getErrorInfo } from "../api/client";

const JobsContext = createContext(null);

/**
 * The job list is shown in the sidebar, on the job descriptions page and
 * (as a count) in page headers, so it is fetched once here. Call
 * `refreshJobs()` after anything that changes it: creating a job,
 * evaluating resumes, deleting an evaluation.
 */
export function JobsProvider({ children }) {
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshJobs = useCallback(async () => {
    try {
      const result = await listJobs();
      setJobs(result);
      setError(null);
    } catch (err) {
      setError(getErrorInfo(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshJobs();
  }, [refreshJobs]);

  const value = useMemo(
    () => ({ jobs, error, isLoading, refreshJobs }),
    [jobs, error, isLoading, refreshJobs]
  );

  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs() {
  const context = useContext(JobsContext);
  if (!context) throw new Error("useJobs must be used inside <JobsProvider>.");
  return context;
}

/** Evaluation count for one job, or null while the list is loading. */
export function useJobEvaluationCount(jobId) {
  const { jobs } = useJobs();
  const job = jobs?.find((item) => item.job_id === jobId);
  return job ? job.candidate_count : null;
}
