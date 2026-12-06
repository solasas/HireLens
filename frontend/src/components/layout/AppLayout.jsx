import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import styles from "./AppLayout.module.css";

export function AppLayout() {
  const contentRef = useRef(null);
  const { pathname, search } = useLocation();

  // The content area is the scroll container, so the browser won't reset
  // it on navigation: start each page (and each ranking page) at the top.
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [pathname, search]);

  return (
    <div className={styles.shell}>
      <Sidebar />
      <main ref={contentRef} className={styles.content}>
        <div className={styles.inner}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
