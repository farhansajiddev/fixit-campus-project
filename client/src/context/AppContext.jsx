// AppContext.jsx: form lists from the API (/api/meta) and the toast message.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState("");
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const loadMeta = useCallback(() => {
    setMetaError("");
    api("/meta").then(({ data }) => setMeta(data)).catch(err => setMetaError(err.message));
  }, []);

  useEffect(loadMeta, [loadMeta]);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const value = useMemo(() => ({ meta, metaError, loadMeta, showToast }), [meta, metaError, loadMeta, showToast]);

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className={`toast toast-${toast?.type ?? "success"}`} role="status" aria-live="polite" hidden={!toast}>
        {toast?.message}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside <AppProvider>");
  return context;
}
