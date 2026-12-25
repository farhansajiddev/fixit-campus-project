// format.js: small display helpers shared by many components.

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toISODate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function addDays(iso, days) {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export const todayISO = () => toISODate(new Date());

export function formatDate(iso) {
  return parseISODate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** "3 days left", "due today", "overdue by 2 days" */
export function dueNote(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return "done";
  if (daysLeft < 0) return `overdue by ${plural(-daysLeft, "day")}`;
  if (daysLeft === 0) return "due today";
  return `${plural(daysLeft, "day")} left`;
}

export const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const ROLE_LABEL = { student: "Student", technician: "Technician", staff: "Staff", admin: "Admin" };

export function formatBytes(n) {
  return n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function timeAgo(value) {
  const minutes = Math.round((Date.now() - new Date(value)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return formatDateTime(value);
}
