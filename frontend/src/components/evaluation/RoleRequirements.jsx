import { hasAnyRequirement, summarizeRequirements } from "../../lib/requirements";
import { Card } from "../common/Card";
import { Chip, ChipList } from "../common/Chip";
import styles from "./RoleRequirements.module.css";

/** "What this role needs", from the job's structured extraction. */
export function RoleRequirements({ structuredData }) {
  const summary = summarizeRequirements(structuredData);
  const facts = [
    ["Experience", summary.experience],
    ["Education", summary.education],
    ["Domain", summary.domain],
  ].filter(([, value]) => value);

  return (
    <Card title="What this role needs" aside="From the job description">
      {!hasAnyRequirement(summary) && (
        <p className={styles.muted}>No specific requirements were found in the job description.</p>
      )}

      {summary.requiredSkills.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.groupTitle}>Required skills</h3>
          <ChipList>
            {summary.requiredSkills.map((skill) => (
              <Chip key={skill} variant="dark">
                {skill}
              </Chip>
            ))}
          </ChipList>
        </div>
      )}

      {summary.preferredSkills.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.groupTitle}>Nice to have</h3>
          <ChipList>
            {summary.preferredSkills.map((skill) => (
              <Chip key={skill} variant="outline">
                {skill}
              </Chip>
            ))}
          </ChipList>
        </div>
      )}

      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label} className={styles.fact}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
