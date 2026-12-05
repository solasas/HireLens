import { forwardRef } from "react";
import { formatBytes, pluralize } from "../../lib/format";
import { Icon } from "../common/Icon";
import styles from "./FileList.module.css";

/** entries: [{ id, file, issue }] where issue comes from validateResumeFile. */
export const FileList = forwardRef(function FileList({ entries, onRemove, onClear, disabled }, ref) {
  const totalBytes = entries.reduce((sum, entry) => sum + entry.file.size, 0);

  return (
    <section ref={ref} className={styles.list} aria-label="Selected files" tabIndex={-1}>
      <header className={styles.header}>
        <span>
          {pluralize(entries.length, "file")} · <span className="mono">{formatBytes(totalBytes)}</span>
        </span>
        {!disabled && (
          <button type="button" className={styles.clear} onClick={onClear}>
            Clear all
          </button>
        )}
      </header>
      <ul className={styles.items}>
        {entries.map(({ id, file, issue }) => (
          <li key={id} className={`${styles.item} ${issue ? styles.flagged : ""}`}>
            <span className={styles.fileIcon} aria-hidden="true">
              PDF
            </span>
            <div className={styles.text}>
              <p className={styles.name} title={file.name}>
                {file.name}
              </p>
              <p className={styles.meta}>
                <span className="mono">{formatBytes(file.size)}</span>
                {" · "}
                {issue ? issue.detail : "PDF"}
              </p>
            </div>
            <span className={`${styles.status} ${issue ? styles.statusBad : styles.statusOk}`}>
              <span className={styles.dot} aria-hidden="true" />
              {issue ? issue.label : "Ready"}
            </span>
            {!disabled && (
              <button
                type="button"
                className={styles.remove}
                onClick={() => onRemove(id)}
                aria-label={`Remove ${file.name}`}
              >
                <Icon name="x" size={18} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
});
