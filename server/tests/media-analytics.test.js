// Workstream C: photos, analytics, CSV export and the summary.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { JPEG, PNG, idOf, setUp, tearDown, validRequest } from "./helpers.js";

let a, mine, photoId;
before(async () => {
  a = await setUp(["farhan", "ayesha", "facilities", "admin"]);
  mine = await idOf(a.farhan, "REQ-1006"); // Farhan's own Open request
});
after(tearDown);

const upload = (agent, id) => agent.post(`/api/requests/${id}/photos`).set("X-Requested-With", "fetch");

describe("Photos", () => {
  test("the reporter uploads a PNG and a JPEG (201); the photo is served with its type", async () => {
    const res = await upload(a.farhan, mine)
      .attach("photos", PNG, { filename: "chair.png", contentType: "image/png" })
      .attach("photos", JPEG, { filename: "chair.jpg", contentType: "image/jpeg" });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.photos.length, 2);
    photoId = res.body.data.photos[0].id;
    const img = await a.ayesha.get(res.body.data.photos[0].url);
    assert.equal(img.status, 200);
    assert.equal(img.headers["content-type"], "image/png");
  });

  test("a text file renamed to .png is refused by its real bytes (415)", async () => {
    const res = await upload(a.farhan, mine)
      .attach("photos", Buffer.from("not really an image"), { filename: "evil.png", contentType: "image/png" });
    assert.equal(res.status, 415);
  });

  test("a photo over 2 MB is refused (413)", async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024 + 10)]);
    const res = await upload(a.farhan, mine).attach("photos", big, { filename: "big.png", contentType: "image/png" });
    assert.equal(res.status, 413);
  });

  test("an upload without the app's header is refused (403)", async () => {
    const res = await a.farhan.post(`/api/requests/${mine}/photos`)
      .attach("photos", PNG, { filename: "x.png", contentType: "image/png" });
    assert.equal(res.status, 403);
  });

  test("another student cannot add photos to someone else's request (403)", async () => {
    const res = await upload(a.ayesha, mine).attach("photos", PNG, { filename: "x.png", contentType: "image/png" });
    assert.equal(res.status, 403);
  });

  test("more than 3 photos in total is refused (409)", async () => {
    await upload(a.farhan, mine).attach("photos", PNG, { filename: "3.png", contentType: "image/png" });
    const res = await upload(a.farhan, mine).attach("photos", PNG, { filename: "4.png", contentType: "image/png" });
    assert.equal(res.status, 409);
  });

  test("others cannot delete a photo (403); the uploader can (204)", async () => {
    assert.equal((await a.ayesha.delete(`/api/requests/${mine}/photos/${photoId}`)).status, 403);
    assert.equal((await a.farhan.delete(`/api/requests/${mine}/photos/${photoId}`)).status, 204);
    assert.equal((await a.farhan.get(`/api/requests/${mine}/photos/${photoId}`)).status, 404);
  });
});

describe("Analytics", () => {
  test("staff get the figures (200) from the seeded history", async () => {
    const res = await a.facilities.get("/api/analytics");
    assert.equal(res.status, 200);
    const d = res.body.data;
    assert.equal(d.weekly.length, 8);
    assert.equal(d.resolved, 20);
    assert.ok(d.onTimeRate > 0 && d.onTimeRate <= 100);
    assert.equal(d.technicians.length, 2);
    assert.ok(d.satisfaction.responses >= 17);
    assert.equal(d.mostAffected[0].affectedCount, 2);
  });

  test("students cannot see analytics (403); a bad period is 400", async () => {
    assert.equal((await a.farhan.get("/api/analytics")).status, 403);
    assert.equal((await a.facilities.get("/api/analytics?weeks=2")).status, 400);
  });
});

describe("CSV export", () => {
  test("staff export the filtered list as CSV (200)", async () => {
    const res = await a.facilities.get("/api/requests/export.csv?status=Closed");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /text\/csv/);
    const lines = res.text.trim().split("\r\n");
    assert.match(lines[0], /"Code","Title"/);
    assert.ok(lines.slice(1).every(l => l.includes('"Closed"')));
  });

  test("a title that looks like a spreadsheet formula is made harmless", async () => {
    await a.ayesha.post("/api/requests").send({ ...validRequest, title: "=HYPERLINK(\"x\")", room: "Z-1" });
    const res = await a.admin.get("/api/requests/export.csv?q=HYPERLINK");
    assert.ok(res.text.includes(`"'=HYPERLINK(""x"")"`));
  });

  test("students cannot export (403)", async () => {
    assert.equal((await a.farhan.get("/api/requests/export.csv")).status, 403);
  });
});

describe("Summary and errors", () => {
  test("the summary counts by status and the user's own numbers", async () => {
    const res = await a.farhan.get("/api/requests/summary");
    assert.equal(res.status, 200);
    assert.equal(res.body.data.byStatus.Closed, 18);
    assert.ok(res.body.data.mineActive >= 3);
  });

  test("bad id is 400, unknown id is 404, unknown route is 404", async () => {
    assert.equal((await a.farhan.get("/api/requests/not-an-id")).status, 400);
    assert.equal((await a.farhan.get("/api/requests/64b000000000000000000000")).status, 404);
    assert.equal((await a.farhan.get("/api/nothing-here")).status, 404);
  });
});
