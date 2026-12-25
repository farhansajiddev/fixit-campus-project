// AuthPages.jsx: login and register pages.
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Field from "../components/Field.jsx";
import { Alert } from "../components/States.jsx";

function AuthLayout({ title, children }) {
  return (
    <div className="auth-page">
      <main className="auth-card" id="main">
        <p className="brand brand-dark"><span className="brand-mark" aria-hidden="true">FC</span> FixIt Campus</p>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}

export function LoginPage() {
  const { user, login, notice } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? "/"} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Log in">
      <Alert type="success">{!error && notice}</Alert>
      <Alert type="error">{error}</Alert>
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label="Campus email">
          {props => <input {...props} type="email" required autoComplete="email" value={form.email}
                           onChange={e => setForm({ ...form, email: e.target.value })} />}
        </Field>
        <Field label="Password">
          {props => <input {...props} type="password" required autoComplete="current-password" value={form.password}
                           onChange={e => setForm({ ...form, password: e.target.value })} />}
        </Field>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
      <p className="auth-switch">New here? <Link to="/register">Create a student account</Link></p>
      <details className="demo-accounts">
        <summary>Demo accounts (seeded test data)</summary>
        <p>Password for all: <code>Campus@123</code></p>
        <ul>
          <li><code>farhan.sajid@campus.edu.pk</code> (student)</li>
          <li><code>ayesha.khan@campus.edu.pk</code> (student)</li>
          <li><code>facilities@campus.edu.pk</code> (staff)</li>
        </ul>
      </details>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (name, value) => { setForm({ ...form, [name]: value }); setErrors({ ...errors, [name]: undefined }); };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (form.password !== form.confirm) {
      setErrors({ confirm: "Passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await register({ name: form.name, email: form.email, password: form.password });
      navigate("/", { replace: true });
    } catch (err) {
      setErrors(err.fields ?? {});
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Create a student account">
      <Alert type="error">{error}</Alert>
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label="Full name" error={errors.name}>
          {props => <input {...props} type="text" required minLength={3} maxLength={40} autoComplete="name"
                           value={form.name} onChange={e => set("name", e.target.value)} />}
        </Field>
        <Field label="Campus email" help="Your university address (.edu or .edu.pk)." error={errors.email}>
          {props => <input {...props} type="email" required autoComplete="email"
                           value={form.email} onChange={e => set("email", e.target.value)} />}
        </Field>
        <Field label="Password" help="At least 8 characters, with a letter and a number." error={errors.password}>
          {props => <input {...props} type="password" required minLength={8} maxLength={72} autoComplete="new-password"
                           value={form.password} onChange={e => set("password", e.target.value)} />}
        </Field>
        <Field label="Confirm password" error={errors.confirm}>
          {props => <input {...props} type="password" required minLength={8} autoComplete="new-password"
                           value={form.confirm} onChange={e => set("confirm", e.target.value)} />}
        </Field>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="auth-switch">Already registered? <Link to="/login">Log in</Link></p>
    </AuthLayout>
  );
}
