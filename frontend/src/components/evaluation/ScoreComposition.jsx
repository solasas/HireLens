import { SCORE_COMPONENTS } from "../../lib/scoring";
import { Card } from "../common/Card";
import styles from "./ScoreComposition.module.css";

/** "How the score is built": the five weights as a stacked bar and legend. */
export function ScoreComposition() {
  return (
    <Card title="How the score is built">
      <div className={styles.bar} aria-hidden="true">
        {SCORE_COMPONENTS.map((component, index) => (
          <span
            key={component.key}
            className={`${styles.segment} ${styles[`tone${index}`]}`}
            style={{ flexGrow: component.weight }}
          />
        ))}
      </div>
      <ul className={styles.legend}>
        {SCORE_COMPONENTS.map((component, index) => (
          <li key={component.key} className={styles.item}>
            <span className={`${styles.swatch} ${styles[`tone${index}`]}`} aria-hidden="true" />
            <span className={styles.label}>{component.label}</span>
            <span className="mono">{Math.round(component.weight * 100)}%</span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        Scores are calculated by rules, not by the AI, so the same resume always gets the same score.
      </p>
    </Card>
  );
}
