import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Hono } from "hono";
import { PGlite } from "@electric-sql/pglite";
import { db } from "../db/index.js";
import { user, apiKeys, playSessions } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { encryptApiKey } from "../lib/crypto.js";
import { normalizeGameState } from "../lib/game-state.js";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { kevContentClassifier } from "../lib/kev-content-classifier.js";
import { createPendingContentFlags } from "../lib/content-flag-policy.js";
import type { AppEnv } from "../lib/types.js";
import { worldRoutes } from "./worlds.js";
import { completionRoutes } from "./completions.js";

after(async () => { if (db.$client instanceof PGlite && !db.$client.closed) await db.$client.close(); });

test("agent import requires authentication and creates only owned drafts", async t => {
  const id = crypto.randomUUID();
  const [account] = await db.insert(user).values({ id, name: "Test", email: `${id}@test.invalid` }).returning();
  t.mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    if (headers.get("X-Test-User") !== id) return null;
    const now = new Date();
    return { user: account!, session: { id, userId: id, token: id, createdAt: now, updatedAt: now, expiresAt: new Date(now.getTime() + 60_000), ipAddress: null, userAgent: null } };
  });
  const app = new Hono<AppEnv>();
  app.route("/api/worlds", worldRoutes);
  const call = (body: unknown, authenticated = true) => app.request("/api/worlds/agent-import/ccv2", {
    method: "POST", headers: { "Content-Type": "application/json", ...(authenticated ? { "X-Test-User": id } : {}) }, body: JSON.stringify(body),
  });
  const card = { spec: "chara_card_v2", data: { name: "Agent test", description: "A skilled cartographer" } };
  assert.equal((await call(card, false)).status, 401);
  assert.equal((await call({ ...card, data: { name: 42 } })).status, 400);
  const response = await call(card);
  assert.equal(response.status, 201, await response.clone().text());
  const result = await response.json() as { data: { creatorId: string; status: string; name: string; schema: { entries: Array<{ content: string }> } } };
  assert.equal(result.data.creatorId, id);
  assert.equal(result.data.status, "draft");
  assert.equal(result.data.name, "Agent test");
  assert.equal(result.data.schema.entries[0]?.content, "A skilled cartographer");

  // Exercise the real completion route with the imported world and a fake
  // upstream provider; no user credentials or external service are involved.
  const keyId = crypto.randomUUID();
  const key = encryptApiKey("fixture-key");
  await db.insert(apiKeys).values({ id: keyId, userId: id, provider: "custom", baseUrl: "https://fixture.example/v1", metadata: { defaultModel: "fixture-model" }, encryptedKey: key.encrypted, keyIv: key.iv, keyTag: key.tag });
  const { eq } = await import("drizzle-orm");
  await db.update(user).set({ preferences: { preferredProvider: "private", activeApiKeyId: keyId } }).where(eq(user.id, id));
  const imported = result.data as typeof result.data & { id: string };
  const world = migrateWorldDefinition(imported.schema as unknown as WorldDefinition);
  const [session] = await db.insert(playSessions).values({ userId: id, worldId: imported.id, state: normalizeGameState(world, {}) as unknown as Record<string, unknown> }).returning();
  t.mock.method(kevContentClassifier, "classify", async (role: "user" | "assistant" | "system", content: string, choices: readonly string[] = []) => ({ ...createPendingContentFlags(role, content, choices), status: "complete" as const, label: "sfw" as const, routingSafe: true, nsfwProbability: .01, sfwProbability: .99, completedAt: new Date().toISOString(), device: "cpu" as const, model: "fixture" }));
  let sent = "";
  t.mock.method(globalThis, "fetch", async (_url: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    sent = String(init?.body ?? "");
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hello from the test character." }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  });
  const aiApp = new Hono<AppEnv>();
  aiApp.use("*", async (c, next) => { c.set("user", { id } as AppEnv["Variables"]["user"]); await next(); });
  for (const route of completionRoutes.routes.filter(r => r.method === "POST" && r.path === "/sessions/:sessionId/completions")) aiApp.post(route.path, route.handler);
  const completion = await aiApp.request(`/sessions/${session!.id}/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "custom/fixture-model", includeLorebook: "matched", messages: [{ role: "user", content: "Introduce yourself" }], maxTokens: 64 }) });
  const events = await completion.text();
  assert.equal(completion.status, 200, events);
  assert.match(events, /event: done/);
  assert.match(events, /Hello from the test character/);
  assert.match(sent, /A skilled cartographer/);
});
