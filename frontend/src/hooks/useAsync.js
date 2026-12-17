import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../services/api";

/** Load data from the API with loading + error state. Ignores responses from superseded requests. */
export function useAsync(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const latest = useRef(0);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++latest.current;
      if (!silent) setState((s) => ({ ...s, loading: true, error: "" }));
      try {
        const data = await fetcher();
        if (id === latest.current) setState({ data, loading: false, error: "" });
      } catch (err) {
        if (id === latest.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  useEffect(() => {
    load();
    return () => {
      latest.current++;
    };
  }, [load]);

  return { ...state, reload: load, refresh: () => load({ silent: true }) };
}
