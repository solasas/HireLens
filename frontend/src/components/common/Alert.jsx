import { Icon } from "./Icon";
import styles from "./Alert.module.css";

const ICON_BY_TONE = { warning: "alertTriangle", danger: "alertTriangle", info: "info" };

/** An inline banner. tone: "warning" | "danger" | "info". */
export function Alert({ tone = "warning", title, children, actions, className = "" }) {
  return (
    <div className={`${styles.wrap} ${className}`} role={tone === "info" ? "status" : "alert"}>
      <div className={`${styles.alert} ${styles[tone]}`}>
        <Icon name={ICON_BY_TONE[tone]} size={20} className={styles.icon} />
        <div className={styles.text}>
          {title && <strong className={styles.title}>{title} </strong>}
          {children}
        </div>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
