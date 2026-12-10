import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getJSON, type Results } from "./api";

type State = { data: Results | null; error: unknown; loading: boolean };
const Ctx = createContext<State>({ data: null, error: null, loading: true });

export function ResultsProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>({ data: null, error: null, loading: true });
  useEffect(() => {
    const ac = new AbortController();
    getJSON<Results>("/api/results", ac.signal)
      .then((data) => set({ data, error: null, loading: false }))
      .catch((error) => { if (!ac.signal.aborted) set({ data: null, error, loading: false }); });
    return () => ac.abort();
  }, []);
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}

export const useResults = () => useContext(Ctx);
