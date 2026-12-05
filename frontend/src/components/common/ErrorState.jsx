import { Button } from "./Button";
import { Icon } from "./Icon";
import styles from "./ErrorState.module.css";

/**
 * A data view that failed to load. `error` is the object from
 * getErrorInfo (or a plain string); its message is already user-facing.
 */
export function ErrorState({ title = "Couldn't load this", error, onRetry }) {
  const message = typeof error === "string" ? error : error?.message;
  return (
    <div className={styles.wrap} role="alert">
      <span className={styles.icon}>
        <Icon name="wifiOff" size={22} />
      </span>
      <h3 className={styles.title}>{title}</h3>
      {message && <p className={styles.message}>{message}</p>}
      {onRetry && (
        <Button variant="secondary" onClick={onRetry} className={styles.retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
