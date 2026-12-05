import { fitTone } from "../../lib/scoring";
import styles from "./FitBadge.module.css";

export function FitBadge({ fitLevel, size = "md" }) {
  if (!fitLevel) return null;
  const tone = fitTone(fitLevel);
  return (
    <span className={`${styles.badge} ${styles[tone]} ${size === "lg" ? styles.lg : ""}`}>
      <span className={styles.dot} aria-hidden="true" />
      {fitLevel}
    </span>
  );
}
