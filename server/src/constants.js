// constants.js: fixed lists, roles, the request lifecycle and the assigned rule.

export const CATEGORIES = [
  "Electrical",
  "Plumbing",
  "Internet / Wi-Fi",
  "HVAC (AC / heating)",
  "Furniture",
  "Cleaning",
  "Security"
];

export const BUILDINGS = [
  "Academic Block A",
  "Academic Block B",
  "Library",
  "Boys Hostel 1",
  "Girls Hostel 1",
  "Cafeteria",
  "Sports Complex"
];

export const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

// Lifecycle (group project): a request is only finished when the reporter closes it
export const STATUSES = ["Open", "Assigned", "In progress", "Resolved", "Closed"];
export const ACTIVE_STATUSES = ["Open", "Assigned", "In progress"]; // still needs work
export const DONE_STATUSES = ["Resolved", "Closed"];

// Which status each action may start from, and where it leads
export const TRANSITIONS = {
  assign: { from: ["Open", "Assigned"], to: "Assigned" },
  start: { from: ["Assigned"], to: "In progress" },
  resolve: { from: ["Assigned", "In progress"], to: "Resolved" },
  close: { from: ["Resolved"], to: "Closed" },
  reopen: { from: ["Resolved"], to: "Open" }
};

export const ROLES = ["student", "technician", "staff", "admin"];
export const MANAGER_ROLES = ["staff", "admin"]; // may assign, change any status, see analytics

// Assigned rule: target response time in days for each priority
export const SLA_DAYS = { Urgent: 1, High: 3, Medium: 7, Low: 14 };

export const MAX_VISIT_DAYS_AHEAD = 30;
export const ROOM_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]{0,19}$/;
export const CAMPUS_EMAIL_PATTERN = /^[^@\s]+@([a-z0-9-]+\.)*edu(\.[a-z]{2})?$/i;

// Photo attachments
export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB each
export const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
