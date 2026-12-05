import { NavLink, useLocation } from "react-router-dom";
import { getHealth } from "../../api/health";
import { useJobs } from "../../context/JobsContext";
import { useAsync } from "../../hooks/useAsync";
import { Icon } from "../common/Icon";
import styles from "./Sidebar.module.css";

const RECENT_JOBS_LIMIT = 5;

const WORKSPACE_LINKS = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/jobs", label: "Job descriptions", icon: "fileText" },
];

function linkClass({ isActive }) {
  return isActive ? `${styles.link} ${styles.active}` : styles.link;
}

export function Sidebar() {
  const { jobs } = useJobs();
  const recentJobs = (jobs ?? []).slice(0, RECENT_JOBS_LIMIT);
  // A job stays highlighted on all of its pages (upload, results,
  // candidate), not only on its ranking.
  const { pathname } = useLocation();

  return (
    <aside className={styles.sidebar}>
      <NavLink to="/" className={styles.brand} aria-label="HireLens home">
        Hire<span>Lens</span>
      </NavLink>

      <nav className={styles.section} aria-label="Workspace">
        <p className={styles.sectionLabel}>Workspace</p>
        {WORKSPACE_LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
            <Icon name={link.icon} size={20} />
            <span className={styles.linkLabel}>{link.label}</span>
            <span className={styles.activeDot} aria-hidden="true" />
          </NavLink>
        ))}
      </nav>

      {recentJobs.length > 0 && (
        <nav className={`${styles.section} ${styles.recent}`} aria-label="Recent jobs">
          <p className={styles.sectionLabel}>Recent jobs</p>
          {recentJobs.map((job) => (
            <NavLink
              key={job.job_id}
              to={`/jobs/${job.job_id}/ranking`}
              className={
                pathname.startsWith(`/jobs/${job.job_id}/`)
                  ? `${styles.jobLink} ${styles.jobActive}`
                  : styles.jobLink
              }
              title={job.title}
            >
              <span className={styles.jobTitle}>{job.title}</span>
              <span className={`${styles.count} mono`}>
                {job.candidate_count}
                <span className="visually-hidden">
                  {job.candidate_count === 1 ? " candidate" : " candidates"}
                </span>
              </span>
            </NavLink>
          ))}
        </nav>
      )}

      <ApiStatus />
    </aside>
  );
}

function ApiStatus() {
  const { data, error, isLoading } = useAsync(getHealth, []);

  let tone = "pending";
  let label = "Checking API…";
  if (!isLoading && error) {
    tone = "down";
    label = "API unreachable";
  } else if (data?.status === "ok") {
    tone = "up";
    label = "API connected";
  } else if (data) {
    tone = "degraded";
    label = "API degraded";
  }

  return (
    <div className={styles.status} role="status">
      <span className={`${styles.statusDot} ${styles[tone]}`} aria-hidden="true" />
      <span className={styles.statusLabel}>{label}</span>
      {data?.version && <span className={`${styles.version} mono`}>v{data.version}</span>}
    </div>
  );
}
