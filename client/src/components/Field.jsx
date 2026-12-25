// Field.jsx: a label + input + help text + server error, wired up for screen readers.
import { useId } from "react";

export default function Field({ label, required, help, error, wide, children }) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

  // The child input receives id, aria-describedby and aria-invalid
  const control = typeof children === "function"
    ? children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })
    : children;

  return (
    <div className={`field${wide ? " field-wide" : ""}`}>
      <label htmlFor={id}>
        {label} {required && <span aria-hidden="true">*</span>}
      </label>
      {control}
      {help && <small id={helpId} className="help">{help}</small>}
      {error && <small id={errorId} className="field-error">{error}</small>}
    </div>
  );
}
