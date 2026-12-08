import { useCallback, useState } from "react";
import { useApi } from "./useApi";
import { useDebounce } from "./useDebounce";
import type { Paginated } from "../types";

/**
 * Paginated + filterable admin list. Changing any filter returns to page 1;
 * the `q` filter is debounced so typing does not fire a request per keystroke.
 */
export function useAdminList<T>(path: string, initial: Record<string, string> = {}, pageSize = 10) {
  const [filters, setFilters] = useState<Record<string, string>>({ q: "", ...initial });
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounce(filters.q, 300);

  const setFilter = useCallback((key: string, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }, []);

  const query = { ...filters, q: debouncedQ, page, page_size: pageSize };
  const api = useApi<Paginated<T>>(path, query);
  return { ...api, filters, setFilter, page, setPage, pageSize };
}
