// UsersPage.jsx: admin account management — create accounts, change roles, deactivate.
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { ROLE_LABEL } from "../lib/format.js";
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useDebounced } from "../lib/hooks.js";
import Field from "../components/Field.jsx";
import { Alert, EmptyState, ErrorState, LoadingState } from "../components/States.jsx";

const EMPTY = { name: "", email: "", password: "", role: "technician" };

function CreateUser({ onCreated }) {
  const { meta, showToast } = useApp();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k, v) => { setForm({ ...form, [k]: v }); setErrors({ ...errors, [k]: undefined }); };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const { data } = await api("/users", { method: "POST", body: form });
      showToast(`${data.name} added as ${ROLE_LABEL[data.role].toLowerCase()}`);
      setForm(EMPTY);
      onCreated();
    } catch (err) {
      setErrors(err.fields ?? {});
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel create-user" onSubmit={handleSubmit}>
      <h2>Add an account</h2>
      <div className="field-grid">
        <Field label="Full name" error={errors.name}>
          {p => <input {...p} type="text" required minLength={3} maxLength={40} value={form.name} onChange={e => set("name", e.target.value)} />}
        </Field>
        <Field label="Campus email" error={errors.email}>
          {p => <input {...p} type="email" required value={form.email} onChange={e => set("email", e.target.value)} />}
        </Field>
        <Field label="Temporary password" help="8+ characters with a letter and a number." error={errors.password}>
          {p => <input {...p} type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={e => set("password", e.target.value)} />}
        </Field>
        <Field label="Role" error={errors.role}>
          {p => (
            <select {...p} value={form.role} onChange={e => set("role", e.target.value)}>
              {meta.roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Adding…" : "Add account"}</button>
      </div>
      <Alert type="error">{error && !Object.keys(errors).length ? error : ""}</Alert>
    </form>
  );
}

export default function UsersPage() {
  const { meta, showToast } = useApp();
  const { user: me } = useAuth();
  const [role, setRole] = useState("all");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const [state, setState] = useState({ status: "loading", users: [], error: "" });
  const [rowError, setRowError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: "loading", error: "" }));
    try {
      const params = new URLSearchParams({ role, ...(query && { q: query }) });
      const { data } = await api(`/users?${params}`);
      setState({ status: "ready", users: data, error: "" });
    } catch (err) {
      setState({ status: "error", users: [], error: err.message });
    }
  }, [role, query]);

  useEffect(() => { load(); }, [load]);

  async function change(user, body, message) {
    setRowError("");
    setBusyId(user.id);
    try {
      const { data } = await api(`/users/${user.id}`, { method: "PATCH", body });
      setState(s => ({ ...s, users: s.users.map(u => (u.id === data.id ? data : u)) }));
      showToast(message(data));
    } catch (err) {
      setRowError(`${user.name}: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main id="main" className="container page-pad">
      <h1>Users</h1>
      <p className="lead-dark">Add technician and staff accounts, change roles, and deactivate accounts that should no longer have access.</p>

      <div className="users-layout">
        <CreateUser onCreated={load} />

        <section className="panel" aria-labelledby="list-title">
          <h2 id="list-title">Accounts</h2>
          <div className="filters users-filters">
            <div className="field">
              <label htmlFor="user-q">Search</label>
              <input id="user-q" type="search" placeholder="Name or email" maxLength={60} value={q} onChange={e => setQ(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="user-role">Role</label>
              <select id="user-role" value={role} onChange={e => setRole(e.target.value)}>
                <option value="all">All roles</option>
                {meta.roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </div>
          </div>
          <Alert type="error">{rowError}</Alert>

          {state.status === "loading" && <LoadingState label="Loading accounts…" />}
          {state.status === "error" && <ErrorState message={state.error} onRetry={load} />}
          {state.status === "ready" && state.users.length === 0 && <EmptyState title="No accounts match." />}
          {state.status === "ready" && state.users.length > 0 && (
            <div className="table-scroll">
              <table className="data-table users-table">
                <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {state.users.map(u => {
                    const self = u.id === me.id;
                    return (
                      <tr key={u.id} className={u.active ? "" : "row-inactive"}>
                        <th scope="row">{u.name}{self && " (you)"}</th>
                        <td>{u.email}</td>
                        <td>
                          <label className="visually-hidden" htmlFor={`role-${u.id}`}>Role for {u.name}</label>
                          <select id={`role-${u.id}`} value={u.role} disabled={self || busyId === u.id}
                                  onChange={e => change(u, { role: e.target.value }, d => `${d.name} is now ${ROLE_LABEL[d.role].toLowerCase()}`)}>
                            {meta.roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                          </select>
                        </td>
                        <td>
                          <button type="button" className={`btn btn-small ${u.active ? "btn-ghost" : "btn-primary"}`} disabled={self || busyId === u.id}
                                  onClick={() => change(u, { active: !u.active }, d => `${d.name} ${d.active ? "reactivated" : "deactivated"}`)}
                                  aria-label={`${u.active ? "Deactivate" : "Reactivate"} ${u.name}`}>
                            {u.active ? "Deactivate" : "Reactivate"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
