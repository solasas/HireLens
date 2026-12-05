import { Button } from "./Button";
import styles from "./NotFoundState.module.css";

export function NotFoundState({
  title = "This page doesn't exist",
  description = "The job or evaluation may have been deleted, or the link is wrong.",
}) {
  return (
    <div className={styles.wrap}>
      <p className={`${styles.code} mono`}>404</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.description}>{description}</p>
      <Button variant="secondary" to="/">
        Go to dashboard
      </Button>
    </div>
  );
}
