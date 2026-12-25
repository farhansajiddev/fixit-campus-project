// NotificationBell.jsx: unread count in the header, and a panel of recent notifications.
// Checks for new ones every 30 seconds while the tab is visible.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { timeAgo } from "../lib/format.js";

const POLL_MS = 30_000;

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const panel = useRef(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data, meta } = await api("/notifications");
      setItems(data);
      setUnread(meta.unread);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return undefined;
    const onClick = e => { if (panel.current && !panel.current.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  async function openItem(item) {
    setOpen(false);
    if (!item.read) {
      setItems(list => list.map(n => (n.id === item.id ? { ...n, read: true } : n)));
      setUnread(n => Math.max(0, n - 1));
      api(`/notifications/${item.id}/read`, { method: "PATCH", body: {} }).catch(() => {});
    }
    navigate(`/requests/${item.requestId}`);
  }

  async function readAll() {
    await api("/notifications/read-all", { method: "POST", body: {} }).catch(() => {});
    setItems(list => list.map(n => ({ ...n, read: true })));
    setUnread(0);
  }

  return (
    <div className="bell" ref={panel}>
      <button type="button" className="bell-button" aria-haspopup="true" aria-expanded={open}
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
              onClick={() => { setOpen(!open); if (!open) load(); }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z" fill="currentColor"/>
        </svg>
        {unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {unread > 0 && <button type="button" className="link-quiet" onClick={readAll}>Mark all read</button>}
          </div>
          {error && <p className="bell-empty">{error}</p>}
          {!error && items.length === 0 && <p className="bell-empty">Nothing yet. Updates on your requests appear here.</p>}
          <ul className="bell-list">
            {items.map(item => (
              <li key={item.id}>
                <button type="button" className={`bell-item${item.read ? "" : " is-unread"}`} onClick={() => openItem(item)}>
                  <span className="bell-text">{item.text}</span>
                  <span className="bell-time">{timeAgo(item.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
