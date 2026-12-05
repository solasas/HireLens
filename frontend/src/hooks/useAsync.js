import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorInfo } from "../api/client";

/**
 * Runs an async function on mount (and whenever `deps` changes),
 * exposing { data, error, isLoading, refetch }.
 *
 * `error` is the normalised object from getErrorInfo
 * ({ status, title, message, fieldErrors }), so pages can branch on
 * status (e.g. render a not-found state on 404) without touching axios.
 *
 * A ref-based flag ignores results that arrive after unmount or after a
 * newer run started.
 */
export function useAsync(asyncFn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const runIdRef = useRef(0);

  const run = useCallback(() => {
    const runId = ++runIdRef.current;
    setIsLoading(true);
    setError(null);
    asyncFn()
      .then((result) => {
        if (runIdRef.current === runId) setData(result);
      })
      .catch((err) => {
        if (runIdRef.current === runId) setError(getErrorInfo(err));
      })
      .finally(() => {
        if (runIdRef.current === runId) setIsLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
    return () => {
      runIdRef.current += 1;
    };
  }, [run]);

  return { data, error, isLoading, refetch: run };
}
