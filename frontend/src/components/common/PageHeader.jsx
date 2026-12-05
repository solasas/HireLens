import { Fragment } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import styles from "./PageHeader.module.css";

/**
 * Breadcrumbs, eyebrow, title, subtitle and page actions.
 * breadcrumbs: [{ label, to? }]. The last crumb is the current page.
 */
export function PageHeader({ breadcrumbs, eyebrow, title, titleAside, leading, subtitle, actions }) {
  return (
    <header className={styles.header}>
      {breadcrumbs?.length > 0 && (
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <Fragment key={`${crumb.label}-${index}`}>
                {crumb.to && !isLast ? (
                  <Link to={crumb.to} className={styles.crumb}>
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={styles.current} aria-current={isLast ? "page" : undefined}>
                    {crumb.label}
                  </span>
                )}
                {!isLast && <Icon name="chevronRight" size={16} className={styles.separator} />}
              </Fragment>
            );
          })}
        </nav>
      )}
      <div className={styles.row}>
        <div className={styles.main}>
          {leading}
          <div className={styles.text}>
            {eyebrow && <div className={styles.eyebrow}>{eyebrow}</div>}
            <div className={styles.titleRow}>
              <h1>{title}</h1>
              {titleAside}
            </div>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </header>
  );
}
