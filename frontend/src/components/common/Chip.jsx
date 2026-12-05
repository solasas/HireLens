import { Icon } from "./Icon";
import styles from "./Chip.module.css";

/**
 * variant: "dark" (required), "outline" (nice to have), "muted",
 *          "matched", "missing", "preferred"
 */
const ICON_BY_VARIANT = { matched: "check", missing: "x", preferred: "check" };

export function Chip({ variant = "muted", size = "md", children }) {
  const icon = ICON_BY_VARIANT[variant];
  return (
    <span className={`${styles.chip} ${styles[variant]} ${size === "sm" ? styles.sm : ""}`}>
      {icon && <Icon name={icon} size={14} strokeWidth={2.25} />}
      {children}
    </span>
  );
}

export function ChipList({ children }) {
  return <div className={styles.list}>{children}</div>;
}
