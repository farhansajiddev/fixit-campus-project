// routes/analytics.js: performance figures for the facilities office (staff and admin).
//
//   GET /api/analytics?weeks=8
//
// "On time" means resolved before the end of the target day set by the assigned rule
// (Urgent 1 day, High 3, Medium 7, Low 14).
import { Router } from "express";
import { CATEGORIES, PRIORITIES } from "../constants.js";
import { Request } from "../models/Request.js";
import { User } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { badRequest } from "../utils/httpError.js";
import { addDays, startOfDay, toISODate } from "../utils/dates.js";

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, requireRole("staff", "admin"));

const DAY_MS = 86_400_000;
const round1 = n => (n === null || n === undefined ? null : Math.round(n * 10) / 10);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null);

/** Monday 00:00 of the week containing `date` (campus time). */
function weekStart(date) {
  const d = startOfDay(date);
  const shift = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(d, -shift);
}

analyticsRouter.get("/", async (req, res) => {
  const weeks = req.query.weeks === undefined ? 8 : Number(req.query.weeks);
  if (!Number.isInteger(weeks) || weeks < 4 || weeks > 26) {
    throw badRequest("Weeks must be a whole number from 4 to 26.", { fields: { weeks: "Use 4 to 26." } });
  }
  const now = new Date();
  const from = addDays(weekStart(now), -7 * (weeks - 1));
  const tz = process.env.TZ || "Asia/Karachi";

  // Resolution time and on-time flag for each request resolved in the period
  const resolvedStage = [
    { $match: { resolvedAt: { $gte: from } } },
    {
      $addFields: {
        days: { $divide: [{ $subtract: ["$resolvedAt", "$createdAt"] }, DAY_MS] },
        onTime: { $lt: ["$resolvedAt", { $add: ["$dueDate", DAY_MS] }] }
      }
    }
  ];

  const [result] = await Request.aggregate([
    {
      $facet: {
        resolved: [
          ...resolvedStage,
          { $group: { _id: null, n: { $sum: 1 }, onTime: { $sum: { $cond: ["$onTime", 1, 0] } }, avgDays: { $avg: "$days" }, reopened: { $sum: { $cond: [{ $gt: ["$reopenCount", 0] }, 1, 0] } } } }
        ],
        byCategory: [
          ...resolvedStage,
          { $group: { _id: "$category", n: { $sum: 1 }, avgDays: { $avg: "$days" }, onTime: { $sum: { $cond: ["$onTime", 1, 0] } } } }
        ],
        byTechnician: [
          ...resolvedStage,
          { $match: { assignee: { $ne: null } } },
          { $group: { _id: "$assignee", n: { $sum: 1 }, avgDays: { $avg: "$days" }, onTime: { $sum: { $cond: ["$onTime", 1, 0] } } } }
        ],
        activeByTechnician: [
          { $match: { isActive: true, assignee: { $ne: null } } },
          { $group: { _id: "$assignee", n: { $sum: 1 } } }
        ],
        activeByPriority: [
          { $match: { isActive: true } },
          { $group: { _id: "$priority", n: { $sum: 1 }, overdue: { $sum: { $cond: [{ $lt: ["$dueDate", startOfDay(now)] }, 1, 0] } } } }
        ],
        createdWeekly: [
          { $match: { createdAt: { $gte: from } } },
          { $group: { _id: { $dateTrunc: { date: "$createdAt", unit: "week", startOfWeek: "monday", timezone: tz } }, n: { $sum: 1 } } }
        ],
        resolvedWeekly: [
          { $match: { resolvedAt: { $gte: from } } },
          { $group: { _id: { $dateTrunc: { date: "$resolvedAt", unit: "week", startOfWeek: "monday", timezone: tz } }, n: { $sum: 1 } } }
        ],
        ratings: [
          { $match: { "feedback.rating": { $gte: 1 } } },
          { $group: { _id: "$feedback.rating", n: { $sum: 1 } } }
        ],
        mostAffected: [
          { $match: { isActive: true, affectedCount: { $gt: 0 } } },
          { $sort: { affectedCount: -1, dueDate: 1 } },
          { $limit: 5 },
          { $project: { code: 1, title: 1, affectedCount: 1, status: 1 } }
        ]
      }
    }
  ]);

  const resolved = result.resolved[0] ?? { n: 0, onTime: 0, avgDays: null, reopened: 0 };

  // Weekly series with every week present (zero when nothing happened)
  const weekKey = d => toISODate(d);
  const created = Object.fromEntries(result.createdWeekly.map(r => [weekKey(r._id), r.n]));
  const done = Object.fromEntries(result.resolvedWeekly.map(r => [weekKey(r._id), r.n]));
  const weekly = Array.from({ length: weeks }, (_, i) => {
    const key = weekKey(addDays(from, 7 * i));
    return { week: key, created: created[key] ?? 0, resolved: done[key] ?? 0 };
  });

  const techs = await User.find({ role: "technician" }).select("name active").sort({ name: 1 });
  const resolvedByTech = Object.fromEntries(result.byTechnician.map(r => [String(r._id), r]));
  const activeByTech = Object.fromEntries(result.activeByTechnician.map(r => [String(r._id), r.n]));

  const ratingCounts = Object.fromEntries(result.ratings.map(r => [r._id, r.n]));
  const ratingTotal = result.ratings.reduce((s, r) => s + r.n, 0);
  const ratingSum = result.ratings.reduce((s, r) => s + r._id * r.n, 0);

  const byCat = Object.fromEntries(result.byCategory.map(r => [r._id, r]));
  const byPri = Object.fromEntries(result.activeByPriority.map(r => [r._id, r]));

  res.json({
    ok: true,
    data: {
      period: { weeks, from: toISODate(from), to: toISODate(now) },
      resolved: resolved.n,
      onTimeRate: pct(resolved.onTime, resolved.n),
      averageResolutionDays: round1(resolved.avgDays),
      reopenRate: pct(resolved.reopened, resolved.n),
      weekly,
      byCategory: CATEGORIES.map(category => ({
        category,
        resolved: byCat[category]?.n ?? 0,
        averageDays: round1(byCat[category]?.avgDays),
        onTimeRate: pct(byCat[category]?.onTime ?? 0, byCat[category]?.n ?? 0)
      })),
      activeByPriority: [...PRIORITIES].reverse().map(priority => ({
        priority, active: byPri[priority]?.n ?? 0, overdue: byPri[priority]?.overdue ?? 0
      })),
      technicians: techs.map(t => ({
        id: t.id,
        name: t.name,
        active: t.active,
        activeJobs: activeByTech[t.id] ?? 0,
        resolved: resolvedByTech[t.id]?.n ?? 0,
        averageDays: round1(resolvedByTech[t.id]?.avgDays),
        onTimeRate: pct(resolvedByTech[t.id]?.onTime ?? 0, resolvedByTech[t.id]?.n ?? 0)
      })),
      satisfaction: {
        average: ratingTotal ? round1(ratingSum / ratingTotal) : null,
        responses: ratingTotal,
        counts: [1, 2, 3, 4, 5].map(r => ({ rating: r, count: ratingCounts[r] ?? 0 }))
      },
      mostAffected: result.mostAffected.map(r => ({
        id: r._id.toString(), code: `REQ-${r.code}`, title: r.title, affectedCount: r.affectedCount, status: r.status
      }))
    }
  });
});
