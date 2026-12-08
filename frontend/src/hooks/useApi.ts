import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../utils/api";

type Query = Record<string, string | number | boolean | undefined | null>;

/**
 * Fetch JSON from the API and re-fetch whenever the path or query changes.
 * Pass `null` as the path to skip fetching (e.g. while waiting for an id).
 */
export function useApi<T>(path: string | null, query?: Query) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const queryKey = JSON.stringify(query ?? {});
  const first = useRef(true);

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    // only show the skeleton on the first load; later reloads keep the old data on screen
    if (first.current) setLoading(true);
    setError(null);
    api
      .get<T>(path, JSON.parse(queryKey), controller.signal)
      .then((d) => {
        setData(d);
        first.current = false;
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, queryKey, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, setData, loading, error, reload };
}
