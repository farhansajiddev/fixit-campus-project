// helpers.js: shared set-up for the API tests.
// Each test file re-seeds the separate test database (MONGODB_URI_TEST), so files do not affect each other.
process.env.NODE_ENV = "test"; // must be set before the app's config is loaded

const { default: request } = await import("supertest");
const { createApp } = await import("../src/app.js");
const { connectDB, disconnectDB } = await import("../src/db.js");
const { seed, DEMO_PASSWORD, DEMO_USERS } = await import("../scripts/seed.js");

export const app = createApp();
export { request, DEMO_PASSWORD };

/** Log in as one of the seeded demo users; returns an agent that keeps the cookie. */
export async function loginAs(key) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email: DEMO_USERS[key].email, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${key}: ${res.status}`);
  return agent;
}

export async function setUp(keys) {
  await connectDB();
  await seed({ quiet: true });
  const agents = {};
  for (const key of keys) agents[key] = await loginAs(key);
  return agents;
}

export const tearDown = () => disconnectDB();

/** id of a seeded request by its code, e.g. idOf(agent, "REQ-1004") */
export async function idOf(agent, code) {
  const res = await agent.get(`/api/requests?q=${code}`);
  return res.body.data.find(r => r.code === code).id;
}

export const validRequest = {
  title: "Ceiling fan making loud noise",
  category: "Electrical",
  building: "Academic Block B",
  room: "B-210",
  priority: "Low",
  safety: true,
  description: "The fan in the middle row rattles loudly and wobbles at full speed.",
  visitDate: ""
};

// Smallest byte patterns the server accepts as each image type (it checks the first bytes)
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
