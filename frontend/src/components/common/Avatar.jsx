import { initials } from "../../lib/format";
import styles from "./Avatar.module.css";

const TONES = ["blue", "green", "amber", "grey"];

function toneFor(name) {
  if (!name) return "grey";
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return TONES[hash % TONES.length];
}

/** size: "sm" | "md" | "lg" */
export function Avatar({ name, size = "md" }) {
  const label = initials(name);
  const tone = label === "?" ? "grey" : toneFor(name);
  return (
    <span className={`${styles.avatar} ${styles[size]} ${styles[tone]}`} aria-hidden="true">
      {label}
    </span>
  );
}
