import styles from "./Card.module.css";

/**
 * White surface with an optional header row.
 * `flush` removes body padding (for tables and lists that run edge to edge).
 */
export function Card({
  title,
  subtitle,
  aside,
  flush = false,
  className = "",
  bodyClassName = "",
  children,
  as: Tag = "section",
}) {
  const hasHeader = title || subtitle || aside;
  return (
    <Tag className={`${styles.card} ${className}`}>
      {hasHeader && (
        <header className={`${styles.header} ${flush ? styles.headerDivided : ""}`}>
          <div className={styles.heading}>
            {title && <h2 className={styles.title}>{title}</h2>}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          {aside && <div className={styles.aside}>{aside}</div>}
        </header>
      )}
      <div className={`${flush ? "" : styles.body} ${hasHeader && !flush ? styles.bodyAfterHeader : ""} ${bodyClassName}`}>
        {children}
      </div>
    </Tag>
  );
}
