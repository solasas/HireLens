import {
  MODERATE_FIT_THRESHOLD,
  STRONG_FIT_THRESHOLD,
  fitTone,
  scorePercent,
  toneFromScore,
} from "../../lib/scoring";
import styles from "./ScoreMeter.module.css";

/**
 * A thin 1–10 bar coloured by fit. With `ticks`, marks the Moderate (5.0)
 * and Strong (7.5) thresholds so scores can be compared at a glance.
 */
export function ScoreMeter({ score, fitLevel, ticks = false, className = "" }) {
  const tone = fitLevel ? fitTone(fitLevel) : toneFromScore(score);
  return (
    <span className={`${styles.track} ${className}`} aria-hidden="true">
      <span className={`${styles.fill} ${styles[tone]}`} style={{ width: `${scorePercent(score)}%` }} />
      {ticks && (
        <>
          <span className={styles.tick} style={{ left: `${scorePercent(MODERATE_FIT_THRESHOLD)}%` }} />
          <span className={styles.tick} style={{ left: `${scorePercent(STRONG_FIT_THRESHOLD)}%` }} />
        </>
      )}
    </span>
  );
}
