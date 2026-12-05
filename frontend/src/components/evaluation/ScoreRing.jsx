import { formatScore } from "../../lib/format";
import { fitTone, scorePercent } from "../../lib/scoring";
import styles from "./ScoreRing.module.css";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreRing({ score, fitLevel }) {
  const progress = scorePercent(score) / 100;
  return (
    <div className={styles.ring}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className={styles.track} cx="60" cy="60" r={RADIUS} />
        <circle
          className={`${styles.value} ${styles[fitTone(fitLevel)]}`}
          cx="60"
          cy="60"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <div className={styles.label}>
        <span className={`${styles.score} mono`}>{formatScore(score)}</span>
        <span className={styles.outOf}>out of 10</span>
      </div>
    </div>
  );
}
