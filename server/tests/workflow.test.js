// Workstream B: request workflow, assignment, "me too", feedback and notifications.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { idOf, setUp, tearDown, validRequest } from "./helpers.js";

let a, newId, bilalId, req1007;
before(async () => {
  a = await setUp(["farhan", "ayesha", "hamza", "bilal", "usman", "facilities"]);
  bilalId = (await a.facilities.get("/api/users/technicians")).body.data.find(t => t.name === "Bilal Ahmed").id;
  req1007 = await idOf(a.ayesha, "REQ-1007");
});
after(tearDown);

describe("Reading and filtering", () => {
  test("lists all 26 seeded requests with paging info", async () => {
    const res = await a.farhan.get("/api/requests?limit=100");
    assert.equal(res.status, 200);
    assert.equal(res.body.meta.total, 26);
  });

  test("status=active, assignee=me and sort=affected work", async () => {
    const active = await a.farhan.get("/api/requests?status=active&limit=100");
    assert.ok(active.body.data.every(r => ["Open", "Assigned", "In progress"].includes(r.status)));

    const mine = await a.bilal.get("/api/requests?assignee=me&status=active");
    assert.deepEqual(mine.body.data.map(r => r.code).sort(), ["REQ-1004", "REQ-1008"]);

    const top = await a.farhan.get("/api/requests?sort=affected&limit=1");
    assert.equal(top.body.data[0].affectedCount, 2);
  });

  test("bad filter values give 400", async () => {
    assert.equal((await a.farhan.get("/api/requests?status=Done")).status, 400);
    assert.equal((await a.farhan.get("/api/requests?assignee=nobody")).status, 400);
  });
});

describe("Create and the duplicate rule", () => {
  test("creates a request; the safety box forces Urgent (201)", async () => {
    const res = await a.farhan.post("/api/requests").send(validRequest);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.priority, "Urgent");
    assert.equal(res.body.data.status, "Open");
    newId = res.body.data.id;
  });

  test("a second report of the same room and category is 409 and points to the original", async () => {
    const res = await a.ayesha.post("/api/requests").send({ ...validRequest, room: "b-210" });
    assert.equal(res.status, 409);
    assert.equal(res.body.duplicateId, newId);
    assert.match(res.body.error, /Me too/);
  });

  test("invalid input gives 422 with field errors", async () => {
    const res = await a.farhan.post("/api/requests").send({ title: "Hi", room: "<b>" });
    assert.equal(res.status, 422);
    assert.ok(res.body.fields.title && res.body.fields.room && res.body.fields.category);
  });
});

describe("Me too", () => {
  test("another student joins (201); joining twice is 409; the reporter cannot join (409)", async () => {
    const res = await a.ayesha.post(`/api/requests/${newId}/affected`).send({});
    assert.equal(res.status, 201);
    assert.equal(res.body.data.affectedCount, 1);
    assert.equal(res.body.data.permissions.isAffected, true);
    assert.equal((await a.ayesha.post(`/api/requests/${newId}/affected`).send({})).status, 409);
    assert.equal((await a.farhan.post(`/api/requests/${newId}/affected`).send({})).status, 409);
  });

  test("the reporter is notified that more people are affected", async () => {
    const res = await a.farhan.get("/api/notifications");
    assert.ok(res.body.data.some(n => n.type === "affected" && n.requestId === newId));
  });

  test("a user can leave the affected list (200), then 404 if not on it", async () => {
    await a.hamza.post(`/api/requests/${newId}/affected`).send({});
    const res = await a.hamza.delete(`/api/requests/${newId}/affected`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.affectedCount, 1);
    assert.equal((await a.hamza.delete(`/api/requests/${newId}/affected`)).status, 404);
  });
});

describe("Lifecycle", () => {
  test("a student cannot assign (403)", async () => {
    const res = await a.farhan.post(`/api/requests/${newId}/transitions`).send({ action: "assign", assigneeId: bilalId });
    assert.equal(res.status, 403);
  });

  test("assigning to someone who is not a technician is 422", async () => {
    const me = (await a.farhan.get("/api/auth/me")).body.data;
    const res = await a.facilities.post(`/api/requests/${newId}/transitions`).send({ action: "assign", assigneeId: me.id });
    assert.equal(res.status, 422);
  });

  test("staff assigns to Bilal (200); Bilal gets a notification", async () => {
    const res = await a.facilities.post(`/api/requests/${newId}/transitions`).send({ action: "assign", assigneeId: bilalId });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "Assigned");
    assert.equal(res.body.data.assignee.name, "Bilal Ahmed");
    const n = await a.bilal.get("/api/notifications");
    assert.ok(n.body.data.some(x => x.type === "assigned" && x.requestId === newId));
  });

  test("the reporter can no longer edit once it is assigned (403)", async () => {
    assert.equal((await a.farhan.patch(`/api/requests/${newId}`).send(validRequest)).status, 403);
  });

  test("a different technician cannot start the job (403); the assignee can (200)", async () => {
    assert.equal((await a.usman.post(`/api/requests/${newId}/transitions`).send({ action: "start" })).status, 403);
    const res = await a.bilal.post(`/api/requests/${newId}/transitions`).send({ action: "start", note: "On my way" });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "In progress");
  });

  test("an action from the wrong status is 409; an unknown action is 422", async () => {
    assert.equal((await a.farhan.post(`/api/requests/${newId}/transitions`).send({ action: "close" })).status, 409);
    assert.equal((await a.farhan.post(`/api/requests/${newId}/transitions`).send({ action: "explode" })).status, 422);
  });

  test("the assignee resolves it (200) and the reporter and affected users are notified", async () => {
    const res = await a.bilal.post(`/api/requests/${newId}/transitions`).send({ action: "resolve", note: "Fan blade rebalanced." });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "Resolved");
    for (const who of [a.farhan, a.ayesha]) {
      const n = await who.get("/api/notifications");
      assert.ok(n.body.data.some(x => x.requestId === newId && /Resolved/.test(x.text)));
    }
  });

  test("only the reporter can close with feedback: other student 403, staff with a rating 403", async () => {
    assert.equal((await a.hamza.post(`/api/requests/${newId}/transitions`).send({ action: "close" })).status, 403);
    assert.equal((await a.facilities.post(`/api/requests/${newId}/transitions`).send({ action: "close", rating: 5 })).status, 403);
  });

  test("a bad rating is 422; the reporter closes with a 5-star rating (200)", async () => {
    assert.equal((await a.farhan.post(`/api/requests/${newId}/transitions`).send({ action: "close", rating: 9 })).status, 422);
    const res = await a.farhan.post(`/api/requests/${newId}/transitions`).send({ action: "close", rating: 5, feedback: "Fixed the same day." });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "Closed");
    assert.deepEqual(res.body.data.feedback, { rating: 5, text: "Fixed the same day." });
    assert.equal(res.body.data.permissions.canJoin, false);
  });

  test("reopening needs a reason (422); with one it goes back to Open and unassigned (200)", async () => {
    assert.equal((await a.ayesha.post(`/api/requests/${req1007}/transitions`).send({ action: "reopen" })).status, 422);
    const res = await a.ayesha.post(`/api/requests/${req1007}/transitions`).send({ action: "reopen", note: "Bins are full again by noon." });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "Open");
    assert.equal(res.body.data.assignee, null);
  });
});

describe("Comments and notifications", () => {
  test("affected users may comment (201); an unrelated student may not (403)", async () => {
    const req1001 = await idOf(a.farhan, "REQ-1001");      // Ayesha's; Hamza is affected
    assert.equal((await a.hamza.post(`/api/requests/${req1001}/comments`).send({ text: "Still broken today." })).status, 201);
    assert.equal((await a.farhan.post(`/api/requests/${req1001}/comments`).send({ text: "Hello there" })).status, 403);
  });

  test("notifications: list with unread count, mark one read, others' are 404, mark all read", async () => {
    const list = await a.bilal.get("/api/notifications");
    assert.equal(list.status, 200);
    assert.ok(list.body.meta.unread > 0);
    const first = list.body.data[0];
    assert.equal((await a.bilal.patch(`/api/notifications/${first.id}/read`).send({})).body.data.read, true);
    assert.equal((await a.farhan.patch(`/api/notifications/${first.id}/read`).send({})).status, 404);
    await a.bilal.post("/api/notifications/read-all").send({});
    assert.equal((await a.bilal.get("/api/notifications")).body.meta.unread, 0);
  });

  test("the reporter deletes their own Open request (204), then it is gone (404)", async () => {
    const id = await idOf(a.farhan, "REQ-1006");
    assert.equal((await a.farhan.delete(`/api/requests/${id}`)).status, 204);
    assert.equal((await a.farhan.get(`/api/requests/${id}`)).status, 404);
  });
});
