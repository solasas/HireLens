import { useRef, useState } from "react";
import { Button } from "../common/Button";
import { Icon } from "../common/Icon";
import styles from "./FileDropzone.module.css";

/**
 * Drag-and-drop or browse. Hands every chosen file to `onAddFiles`
 * unfiltered: validation happens in the list so a rejected file is
 * shown with a reason instead of silently disappearing.
 */
export function FileDropzone({ onAddFiles, disabled }) {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef(null);

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragActive(false);
    if (disabled) return;
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length) onAddFiles(files);
  };

  return (
    <div
      className={`${styles.dropzone} ${isDragActive ? styles.active : ""} ${
        disabled ? styles.disabled : ""
      }`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setIsDragActive(true);
      }}
      onDragLeave={() => setIsDragActive(false)}
      onDrop={handleDrop}
    >
      <span className={styles.icon}>
        <Icon name="upload" size={24} />
      </span>
      <p className={styles.title}>Drag PDF resumes here</p>
      <p className={styles.or}>or</p>
      <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
        Browse files
      </Button>
      <p className={styles.hint}>PDF only · up to 10 MB each · text-based, not scanned</p>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        disabled={disabled}
        className="visually-hidden"
        tabIndex={-1}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onAddFiles(files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
