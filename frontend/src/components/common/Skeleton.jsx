import styles from "./Skeleton.module.css";

export function SkeletonBar({ width = "100%", height = 12, className = "" }) {
  return <span className={`${styles.bar} ${className}`} style={{ width, height }} />;
}

/** Placeholder rows shaped like a list of people (avatar, name, value). */
export function SkeletonRows({ rows = 4 }) {
  const widths = ["62%", "48%", "56%", "40%", "52%"];
  return (
    <div className={styles.rows} role="status" aria-live="polite">
      <span className="visually-hidden">Loading…</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.row}>
          <span className={styles.circle} />
          <SkeletonBar width={widths[index % widths.length]} />
          <SkeletonBar width="14%" height={22} className={styles.pill} />
        </div>
      ))}
    </div>
  );
}

/** Whole-page placeholder: header lines plus a card of rows. */
export function PageSkeleton({ rows = 5 }) {
  return (
    <div className={styles.page}>
      <SkeletonBar width={140} height={14} />
      <SkeletonBar width={320} height={34} className={styles.title} />
      <SkeletonBar width={420} height={14} />
      <div className={styles.card}>
        <SkeletonRows rows={rows} />
      </div>
    </div>
  );
}
