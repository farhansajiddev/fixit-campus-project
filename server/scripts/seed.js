// seed.js: reset the database to the demo data.
//   npm run seed
// WARNING: deletes all users, requests and notifications in the database named in MONGODB_URI.
//
// Data: 8 demo accounts (all four roles), the 8 core requests from Assignments 1-3 (REQ-1001..1008),
// and 18 older requests spread over the last 8 weeks so the analytics page has history.
// All people and records are invented. Dates are relative to today.
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../src/db.js";
import { Counter } from "../src/models/Counter.js";
import { Notification } from "../src/models/Notification.js";
import { Request } from "../src/models/Request.js";
import { User } from "../src/models/User.js";
import { addDays, startOfDay } from "../src/utils/dates.js";

export const DEMO_PASSWORD = "Campus@123";

export const DEMO_USERS = {
  farhan: { name: "Farhan Sajid", email: "farhan.sajid@campus.edu.pk", role: "student" },
  ayesha: { name: "Ayesha Khan", email: "ayesha.khan@campus.edu.pk", role: "student" },
  hamza: { name: "Hamza Ali", email: "hamza.ali@campus.edu.pk", role: "student" },
  sana: { name: "Sana Javed", email: "sana.javed@campus.edu.pk", role: "student" },
  bilal: { name: "Bilal Ahmed", email: "bilal.tech@campus.edu.pk", role: "technician" },
  usman: { name: "Usman Tariq", email: "usman.tech@campus.edu.pk", role: "technician" },
  facilities: { name: "Facilities Office", email: "facilities@campus.edu.pk", role: "staff" },
  admin: { name: "System Admin", email: "admin@campus.edu.pk", role: "admin" }
};

// [owner, title, category, building, room, priority, status, safety, daysAgo, description, assignee, affected[], rating]
const CORE = [
  ["ayesha", "Projector not turning on", "Electrical", "Academic Block A", "A-104", "High", "Open", false, 5,
    "The ceiling projector shows no power light. Tried the remote and the wall switch. Lecture at 9am tomorrow.", null, ["hamza", "sana"]],
  ["hamza", "Wi-Fi drops every few minutes", "Internet / Wi-Fi", "Boys Hostel 1", "Room 212", "Medium", "In progress", false, 3,
    "Connection to the hostel network disconnects roughly every five minutes on the second floor, all devices.", "usman", ["farhan"]],
  ["sana", "Water leaking under washroom sink", "Plumbing", "Girls Hostel 1", "Washroom 2F", "High", "Closed", false, 9,
    "Pipe joint under the middle sink drips constantly and the floor stays wet. Someone may slip.", "bilal", [], 5],
  ["farhan", "Sparking socket near study desks", "Electrical", "Library", "L2 Reading Hall", "Urgent", "Assigned", true, 2,
    "Wall socket by desk 14 sparked when a charger was plugged in. There is a burn mark. We taped a note on it.", "bilal", ["ayesha"]],
  ["sana", "AC blowing warm air", "HVAC (AC / heating)", "Academic Block B", "B-301", "Medium", "Open", false, 1,
    "The split AC runs but only blows room-temperature air. The room gets very stuffy during afternoon labs.", null, []],
  ["farhan", "Broken chair in computer lab", "Furniture", "Academic Block A", "Lab 3", "Low", "Open", false, 10,
    "One of the rolling chairs at station 22 has a cracked base and tilts to one side. Moved it to the corner.", null, []],
  ["ayesha", "Overflowing bins near entrance", "Cleaning", "Cafeteria", "Main Hall", "Medium", "Resolved", false, 4,
    "Both bins at the main entrance were full by lunch and rubbish was spreading onto the floor.", "usman", []],
  ["farhan", "Gate card reader not working", "Security", "Sports Complex", "Main Gate", "High", "In progress", false, 4,
    "The card reader at the main gate shows a red light for every card. The guard is opening the gate by hand.", "bilal", ["sana", "hamza"]]
];

// [owner, title, category, building, room, priority, daysAgo, daysToResolve, assignee, rating]
const HISTORY = [
  ["hamza", "Tube light flickering in corridor", "Electrical", "Boys Hostel 1", "Corridor 1F", "Medium", 54, 4, "bilal", 4],
  ["sana", "Shower drain blocked", "Plumbing", "Girls Hostel 1", "Washroom 1F", "High", 52, 2, "usman", 5],
  ["ayesha", "Library Wi-Fi very slow", "Internet / Wi-Fi", "Library", "L1 Study Area", "Medium", 49, 9, "usman", 2],
  ["farhan", "Desk drawer stuck", "Furniture", "Academic Block B", "B-112", "Low", 47, 6, "bilal", 4],
  ["hamza", "Water cooler leaking", "Plumbing", "Cafeteria", "Main Hall", "High", 43, 5, "usman", 3],
  ["sana", "Exposed wire near stairs", "Electrical", "Academic Block A", "Stairwell 2", "Urgent", 40, 1, "bilal", 5],
  ["ayesha", "AC remote missing", "HVAC (AC / heating)", "Academic Block A", "A-210", "Low", 36, 3, "usman", 4],
  ["farhan", "Lab door lock jammed", "Security", "Academic Block B", "Lab 5", "High", 33, 4, "bilal", 3],
  ["hamza", "Tiles cracked in washroom", "Plumbing", "Boys Hostel 1", "Washroom 3F", "Low", 29, 10, "usman", 4],
  ["sana", "Router lights off in common room", "Internet / Wi-Fi", "Girls Hostel 1", "Common Room", "Medium", 26, 2, "usman", 5],
  ["ayesha", "Spill not cleaned in corridor", "Cleaning", "Academic Block B", "Corridor 2F", "Medium", 22, 1, "bilal", 4],
  ["farhan", "Heater not working in reading room", "HVAC (AC / heating)", "Library", "L3 Reading Room", "High", 19, 5, "bilal", 2],
  ["hamza", "Broken bench outside gym", "Furniture", "Sports Complex", "Gym Entrance", "Low", 16, 7, "usman", 4],
  ["sana", "CCTV camera pointing at wall", "Security", "Cafeteria", "Back Door", "Medium", 13, 3, "bilal", 5],
  ["ayesha", "Ceiling fan wobbling", "Electrical", "Academic Block A", "A-301", "Medium", 11, 2, "bilal", 4],
  ["farhan", "Tap left running, handle broken", "Plumbing", "Academic Block B", "Washroom GF", "High", 8, 4, "usman", 3],
  ["hamza", "Dustbin missing near lab", "Cleaning", "Academic Block A", "Lab 1", "Low", 6, 2, "usman", 5],
  ["sana", "Socket loose in hostel room", "Electrical", "Girls Hostel 1", "Room 118", "High", 3, 1, "bilal", null]
];

const at = (base, days, hour = 10) => {
  const d = addDays(base, days);
  d.setHours(hour, 15, 0, 0);
  return d;
};

export async function seed({ quiet = false } = {}) {
  await Promise.all([User.deleteMany({}), Request.deleteMany({}), Counter.deleteMany({}), Notification.deleteMany({})]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const u = {};
  for (const [key, info] of Object.entries(DEMO_USERS)) {
    u[key] = await User.create({ ...info, passwordHash });
  }
  const by = user => ({ by: user._id, byName: user.name, byRole: user.role });
  const staff = u.facilities;
  const today = startOfDay();

  // Core requests first, so they keep the numbers REQ-1001 ... REQ-1008
  for (const [owner, title, category, building, room, priority, status, safety, daysAgo, description, tech, affected, rating] of CORE) {
    const created = at(today, -daysAgo, 9);
    const activity = [{ type: "created", ...by(u[owner]), at: created }];
    for (const a of affected) activity.push({ type: "affected", text: "Also affected", ...by(u[a]), at: at(created, 0, 13) });
    const doc = {
      owner: u[owner]._id, title, category, building, room, priority, status, safety, description,
      createdAt: created, affected: affected.map(a => u[a]._id), assignee: tech ? u[tech]._id : null, activity
    };
    if (tech) activity.push({ type: "assigned", text: `Assigned to ${u[tech].name}`, from: "Open", to: "Assigned", ...by(staff), at: at(created, 0, 15) });
    if (["In progress", "Resolved", "Closed"].includes(status)) {
      activity.push({ type: "status", from: "Assigned", to: "In progress", ...by(u[tech]), at: at(created, 1, 10) });
    }
    if (title.startsWith("Wi-Fi")) {
      activity.push({ type: "comment", text: "It is worst between 9pm and midnight.", ...by(u[owner]), at: at(created, 1, 22) });
      activity.push({ type: "comment", text: "Replacing the access point on your floor tomorrow.", ...by(u[tech]), at: at(created, 2, 11) });
    }
    if (["Resolved", "Closed"].includes(status)) {
      doc.resolvedAt = at(created, 1, 16);
      activity.push({ type: "status", from: "In progress", to: "Resolved", text: "Fixed and checked.", ...by(u[tech]), at: doc.resolvedAt });
    }
    if (status === "Closed") {
      doc.closedAt = at(created, 2, 9);
      doc.feedback = { rating, text: "Quick and tidy repair.", at: doc.closedAt };
      activity.push({ type: "feedback", text: `Rated ${rating}/5: Quick and tidy repair.`, ...by(u[owner]), at: doc.closedAt });
      activity.push({ type: "status", from: "Resolved", to: "Closed", ...by(u[owner]), at: doc.closedAt });
    }
    await Request.create(doc);
  }

  // Older, finished requests for the analytics history
  for (const [owner, title, category, building, room, priority, daysAgo, toResolve, tech, rating] of HISTORY) {
    const created = at(today, -daysAgo, 11);
    const resolvedAt = at(created, toResolve, 15);
    const closed = rating !== null;
    const closedAt = closed ? at(created, toResolve + 1, 10) : null;
    const activity = [
      { type: "created", ...by(u[owner]), at: created },
      { type: "assigned", text: `Assigned to ${u[tech].name}`, from: "Open", to: "Assigned", ...by(staff), at: at(created, 0, 14) },
      { type: "status", from: "Assigned", to: "In progress", ...by(u[tech]), at: at(created, Math.min(1, toResolve), 9) },
      { type: "status", from: "In progress", to: "Resolved", text: "Done.", ...by(u[tech]), at: resolvedAt }
    ];
    if (closed) {
      activity.push({ type: "feedback", text: `Rated ${rating}/5`, ...by(u[owner]), at: closedAt });
      activity.push({ type: "status", from: "Resolved", to: "Closed", ...by(u[owner]), at: closedAt });
    }
    await Request.create({
      owner: u[owner]._id, title, category, building, room, priority, description: `${title}. Reported for the facilities office to check and fix.`,
      status: closed ? "Closed" : "Resolved", createdAt: created, assignee: u[tech]._id,
      resolvedAt, closedAt, feedback: closed ? { rating, at: closedAt } : undefined, activity
    });
  }

  // A few unread notifications so the bell has something to show
  const req = code => Request.findOne({ code });
  const sparking = await req(1004);
  const gate = await req(1008);
  await Notification.insertMany([
    { user: u.farhan._id, request: sparking._id, code: "REQ-1004", type: "assigned", text: "REQ-1004 was assigned to a technician" },
    { user: u.farhan._id, request: gate._id, code: "REQ-1008", type: "status", text: "REQ-1008 is now In progress" },
    { user: u.bilal._id, request: sparking._id, code: "REQ-1004", type: "assigned", text: "REQ-1004 \"Sparking socket near study desks\" was assigned to you" }
  ]);

  if (!quiet) {
    console.log(`Seeded ${Object.keys(DEMO_USERS).length} demo users and ${CORE.length + HISTORY.length} requests.`);
    console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
  }
  return u;
}

if (process.argv[1]?.endsWith("seed.js")) {
  try {
    await connectDB();
    await seed();
  } catch (err) {
    console.error("Seeding failed:", err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}
