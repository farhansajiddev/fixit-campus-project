// Workstream A: accounts and access control.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { app, loginAs, request, setUp, tearDown, DEMO_PASSWORD } from "./helpers.js";

let a;
before(async () => { a = await setUp(["farhan", "facilities", "admin", "bilal"]); });
after(tearDown);

describe("Authentication", () => {
  test("guest cannot read requests (401)", async () => {
    assert.equal((await request(app).get("/api/requests")).status, 401);
  });

  test("wrong password is rejected with a generic message (401)", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "farhan.sajid@campus.edu.pk", password: "wrong-pass1" });
    assert.equal(res.status, 401);
    assert.match(res.body.error, /incorrect/);
  });

  test("register validates on the server (422)", async () => {
    const res = await request(app).post("/api/auth/register").send({ name: "A", email: "x@gmail.com", password: "short" });
    assert.equal(res.status, 422);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ["email", "name", "password"]);
  });

  test("register always creates a student, even if another role is sent (201)", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ name: "New Student", email: "new.student@campus.edu.pk", password: "Password123", role: "admin" });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.role, "student");
    assert.ok(res.headers["set-cookie"][0].includes("HttpOnly"));
  });

  test("password hashes are never returned", async () => {
    const res = await a.admin.get("/api/users");
    assert.ok(!JSON.stringify(res.body).includes("passwordHash"));
    assert.ok(!JSON.stringify(res.body).includes("$2"));
  });

  test("a request from another website is blocked (403)", async () => {
    const res = await a.farhan.post("/api/requests").set("Origin", "https://evil.example").send({});
    assert.equal(res.status, 403);
  });
});

describe("Roles", () => {
  test("only admin can list accounts (staff 403, student 403, admin 200)", async () => {
    assert.equal((await a.facilities.get("/api/users")).status, 403);
    assert.equal((await a.farhan.get("/api/users")).status, 403);
    const res = await a.admin.get("/api/users?role=technician");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.map(u => u.name).sort(), ["Bilal Ahmed", "Usman Tariq"]);
  });

  test("staff can list active technicians with their workload", async () => {
    const res = await a.facilities.get("/api/users/technicians");
    assert.equal(res.status, 200);
    const bilal = res.body.data.find(t => t.name === "Bilal Ahmed");
    assert.equal(bilal.activeJobs, 2); // REQ-1004 and REQ-1008
    assert.equal((await a.farhan.get("/api/users/technicians")).status, 403);
  });

  test("admin creates a technician (201); same email again is 409; bad role is 422", async () => {
    const body = { name: "Kamran Shah", email: "kamran.tech@campus.edu.pk", password: "Password123", role: "technician" };
    const res = await a.admin.post("/api/users").send(body);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.role, "technician");
    assert.equal((await a.admin.post("/api/users").send(body)).status, 409);
    assert.equal((await a.admin.post("/api/users").send({ ...body, email: "k2@campus.edu.pk", role: "boss" })).status, 422);
  });

  test("staff cannot create accounts (403)", async () => {
    const res = await a.facilities.post("/api/users")
      .send({ name: "Sneaky Admin", email: "sneaky@campus.edu.pk", password: "Password123", role: "admin" });
    assert.equal(res.status, 403);
  });

  test("admin cannot change their own role (409)", async () => {
    const me = (await a.admin.get("/api/auth/me")).body.data;
    assert.equal((await a.admin.patch(`/api/users/${me.id}`).send({ role: "student" })).status, 409);
  });

  test("a technician with active jobs cannot be deactivated or moved (409)", async () => {
    const techs = (await a.admin.get("/api/users?role=technician")).body.data;
    const bilal = techs.find(t => t.name === "Bilal Ahmed");
    const res = await a.admin.patch(`/api/users/${bilal.id}`).send({ active: false });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /active job/);
  });
});

describe("Deactivation", () => {
  test("a deactivated user is logged out at once and cannot log back in; reactivating restores access", async () => {
    const hamza = await loginAs("hamza");
    assert.equal((await hamza.get("/api/requests")).status, 200);

    const users = (await a.admin.get("/api/users?q=hamza")).body.data;
    const id = users[0].id;
    assert.equal((await a.admin.patch(`/api/users/${id}`).send({ active: false })).status, 200);

    assert.equal((await hamza.get("/api/requests")).status, 401);           // existing session stops
    const login = await request(app).post("/api/auth/login").send({ email: "hamza.ali@campus.edu.pk", password: DEMO_PASSWORD });
    assert.equal(login.status, 403);                                         // cannot log in

    assert.equal((await a.admin.patch(`/api/users/${id}`).send({ active: true })).status, 200);
    assert.equal((await loginAs("hamza").then(ag => ag.get("/api/requests"))).status, 200);
  });

  test("after logout the session no longer works (401)", async () => {
    const agent = await loginAs("sana");
    assert.equal((await agent.post("/api/auth/logout").send({})).status, 204);
    assert.equal((await agent.get("/api/auth/me")).status, 401);
  });
});
