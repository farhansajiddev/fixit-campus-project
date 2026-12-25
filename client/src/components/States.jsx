// States.jsx: reusable loading, error, empty and message boxes.

export function LoadingState({ label = "Loading…" }) {
  return (
    <div className="loading-state" role="status">
      <span className="spinner" aria-hidden="true" /> {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="error-state" role="alert">
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn-small btn-primary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ title, hint, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <p><strong>{title}</strong></p>
      {hint && <p>{hint}</p>}
      {onAction && <button type="button" className="btn btn-small btn-primary" onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}

/** Coloured message box: type is "success", "warning" or "error". */
export function Alert({ type, children }) {
  if (!children) return null;
  return (
    <div className={`form-status show ${type}`} role={type === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}
