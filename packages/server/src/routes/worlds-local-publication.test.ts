import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Hono } from "hono";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { user, worlds, worldPendingEdits, worldVersions } from "../db/schema.js";
import { edition } from "../edition/index.js";
import { auth } from "../lib/auth.js";
import { env } from "../lib/env.js";
import { installationSharedWorldIds, isInstallationSharedWorld } from "../lib/installation-shared-worlds.js";
import { worldEditLockMiddleware } from "../lib/world-edit-lock.js";
import type { AppEnv } from "../lib/types.js";
import { worldRoutes } from "./worlds.js";

after(async () => {
  if (db.$client instanceof PGlite && !db.$client.closed) await db.$client.close();
});

test("local publication keeps owner control, first publication dates, and direct editing", async (t) => {
  const ownerId = crypto.randomUUID(), readerId = crypto.randomUUID(), adminId = crypto.randomUUID();
  const worldId = crypto.randomUUID(), exampleId = crypto.randomUUID(), untouchedId = crypto.randomUUID(), coverlessId = crypto.randomUUID(), bannerlessId = crypto.randomUUID();
  const beforeDate = new Date("2026-10-01T00:00:00.000Z");
  const bannerImageUrl = `@asset:${crypto.randomUUID()}`;
  const schema = { name: "Local story", version: "1.0.0", entries: [{ id: "character", name: "Character", content: "Original lore", role: "character" }], variables: [], rules: [], settings: {}, bannerImageUrl };
  const accounts = await db.insert(user).values([
    { id: ownerId, name: "Owner", email: `${ownerId}@test.invalid` },
    { id: readerId, name: "Reader", email: `${readerId}@test.invalid` },
    { id: adminId, name: "Admin", email: `${adminId}@test.invalid`, role: "admin" },
  ]).returning();
  await db.insert(worlds).values([
    { id: worldId, creatorId: ownerId, name: schema.name, schema, thumbnailUrl: "https://example.invalid/cover.webp", visibility: "followers", updatedAt: beforeDate },
    { id: exampleId, creatorId: ownerId, name: "Installation example", schema, updatedAt: beforeDate },
    { id: untouchedId, creatorId: ownerId, name: "Other private draft", schema, updatedAt: beforeDate },
    { id: coverlessId, creatorId: ownerId, name: "Needs a cover", schema, updatedAt: beforeDate },
    { id: bannerlessId, creatorId: ownerId, name: "Needs a banner", schema: { ...schema, bannerImageUrl: "" }, thumbnailUrl: "https://example.invalid/cover.webp", updatedAt: beforeDate },
  ]);
  const previousEdition = env.YUMINA_EDITION;
  const previousExamples = process.env.YUMINA_SHARED_WORLD_IDS;
  env.YUMINA_EDITION = "local";
  process.env.YUMINA_SHARED_WORLD_IDS = exampleId;
  t.after(() => {
    env.YUMINA_EDITION = previousEdition;
    if (previousExamples === undefined) delete process.env.YUMINA_SHARED_WORLD_IDS;
    else process.env.YUMINA_SHARED_WORLD_IDS = previousExamples;
  });
  let runtimeEdition: "local" | "hosted" = "local";
  const editionInfo = edition.info();
  t.mock.method(edition, "info", () => ({ ...editionInfo, edition: runtimeEdition }));
  t.mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const account = accounts.find((entry) => entry.id === headers.get("X-Test-User"));
    if (!account) return null;
    const now = new Date();
    return { user: account, session: { id: account.id, userId: account.id, token: account.id, createdAt: now, updatedAt: now, expiresAt: new Date(now.getTime() + 60_000), ipAddress: null, userAgent: null } };
  });
  const app = new Hono<AppEnv>();
  app.use("/api/*", worldEditLockMiddleware);
  app.route("/api/worlds", worldRoutes);
  const call = (body: unknown, actorId: string = ownerId, id: string = worldId) => app.request(`/api/worlds/${id}/local-publication`, {
    method: "PATCH", headers: { "Content-Type": "application/json", ...(actorId ? { "X-Test-User": actorId } : {}) }, body: JSON.stringify(body),
  });
  const read = async (id = worldId) => (await db.select().from(worlds).where(eq(worlds.id, id)))[0]!;
  const original = await read();
  const originalExample = await read(exampleId);
  const originalOther = await read(untouchedId);

  await t.test("anonymous, non-owner, administrator, and unknown-world requests cannot publish", async () => {
    assert.equal((await call({ published: true }, "")).status, 401);
    for (const actorId of [readerId, adminId]) assert.equal((await call({ published: true }, actorId)).status, 404);
    assert.equal((await call({ published: true }, ownerId, crypto.randomUUID())).status, 404);
    assert.deepEqual(await read(), original);
  });

  await t.test("hosted edition refuses direct publication", async () => {
    runtimeEdition = "hosted";
    try {
      for (const published of [true, false]) assert.equal((await call({ published })).status, 404);
      assert.deepEqual(await read(), original);
    } finally { runtimeEdition = "local"; }
  });

  await t.test("malformed JSON and non-boolean or extra fields cannot change publication", async () => {
    for (const body of [null, [], true, {}, { published: "true" }, { published: 1 }, { published: null }, { published: true, creatorId: readerId }]) {
      assert.equal((await call(body)).status, 400);
    }
    const malformed = await app.request(`/api/worlds/${worldId}/local-publication`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-Test-User": ownerId }, body: "{",
    });
    assert.equal(malformed.status, 400);
    assert.deepEqual(await read(), original);
  });

  await t.test("a missing or blank portrait cover blocks publication without changing the card", async () => {
    for (const thumbnailUrl of [null, "", "  \t  "]) {
      await db.update(worlds).set({ thumbnailUrl }).where(eq(worlds.id, coverlessId));
      const before = await read(coverlessId);
      const response = await call({ published: true }, ownerId, coverlessId);
      assert.equal(response.status, 400);
      assert.equal((await response.json() as { code: string }).code, "COVER_REQUIRED");
      assert.deepEqual(await read(coverlessId), before);
    }
    await db.update(worlds).set({ status: "published", isPublished: true, thumbnailUrl: null }).where(eq(worlds.id, coverlessId));
    const removal = await call({ published: false }, ownerId, coverlessId);
    assert.equal(removal.status, 200, await removal.clone().text());
    assert.equal((await read(coverlessId)).isPublished, false, "coverless legacy cards can still be unpublished");
  });

  await t.test("a missing, blank, or invalid page banner blocks publication without changing the card", async () => {
    for (const bannerImageUrl of [undefined, "", "  \t  ", "https://example.invalid/banner.webp", "@asset:invalid"]) {
      await db.update(worlds).set({ schema: { ...schema, bannerImageUrl } }).where(eq(worlds.id, bannerlessId));
      const before = await read(bannerlessId);
      const response = await call({ published: true }, ownerId, bannerlessId);
      assert.equal(response.status, 400);
      assert.equal((await response.json() as { code: string }).code, "BANNER_REQUIRED");
      assert.deepEqual(await read(bannerlessId), before);
    }
    await db.update(worlds).set({ status: "published", isPublished: true, schema: { ...schema, bannerImageUrl: "" } }).where(eq(worlds.id, bannerlessId));
    const removal = await call({ published: false }, ownerId, bannerlessId);
    assert.equal(removal.status, 200, await removal.clone().text());
    assert.equal((await read(bannerlessId)).isPublished, false, "bannerless legacy cards can still be unpublished");
  });

  await t.test("hosted review submissions also require the page banner", async () => {
    runtimeEdition = "hosted";
    try {
      await db.update(worlds).set({ language: "en", schema: { ...schema, bannerImageUrl: "" } }).where(eq(worlds.id, bannerlessId));
      const before = await read(bannerlessId);
      const response = await app.request(`/api/worlds/${bannerlessId}/status`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Test-User": ownerId },
        body: JSON.stringify({ status: "pending_review" }),
      });
      assert.equal(response.status, 400, await response.clone().text());
      assert.equal((await response.json() as { code: string }).code, "BANNER_REQUIRED");
      assert.deepEqual(await read(bannerlessId), before);
    } finally { runtimeEdition = "local"; }
  });

  let firstPublishedAt: string;
  await t.test("publishing makes the card public and exposes it to another account", async () => {
    const response = await call({ published: true });
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    const body = await response.json() as { data: { id: string; status: string; isPublished: boolean; publishedAt: string; updatedAt: string } };
    firstPublishedAt = body.data.publishedAt;
    assert.deepEqual(Object.keys(body.data).sort(), ["id", "status", "isPublished", "publishedAt", "updatedAt"].sort());
    assert.deepEqual(body.data, { id: worldId, status: "published", isPublished: true, publishedAt: firstPublishedAt, updatedAt: firstPublishedAt });
    assert.ok(Date.parse(firstPublishedAt) > beforeDate.getTime());
    const saved = await read();
    assert.deepEqual(saved.schema, original.schema);
    assert.equal(saved.creatorId, ownerId);
    assert.equal(saved.reviewStatus, original.reviewStatus);
    assert.equal(saved.visibility, "public");
    const listing = await app.request("/api/worlds", { headers: { "X-Test-User": readerId } });
    assert.equal(listing.status, 200);
    const listed = await listing.json() as { data: Array<{ id: string; bannerImageUrl: string | null }> };
    assert.deepEqual(listed.data.map((entry) => entry.id).sort(), [worldId, exampleId].sort());
    assert.ok(listed.data.find((entry) => entry.id === worldId)?.bannerImageUrl?.includes(bannerImageUrl.slice(7)), "the owned-world picker receives banner readiness");
  });

  await t.test("removing and republishing retain the first publication date", async () => {
    for (const published of [true, false, false, true]) {
      const response = await call({ published });
      assert.equal(response.status, 200);
      const body = await response.json() as { data: { status: string; isPublished: boolean; publishedAt: string; updatedAt: string } };
      assert.equal(body.data.status, published ? "published" : "unpublished");
      assert.equal(body.data.isPublished, published);
      assert.equal(body.data.publishedAt, firstPublishedAt);
      assert.ok(Date.parse(body.data.updatedAt) >= Date.parse(firstPublishedAt));
      if (!published) {
        const listing = await app.request("/api/worlds", { headers: { "X-Test-User": readerId } });
        const listed = await listing.json() as { data: Array<{ id: string }> };
        assert.deepEqual(listed.data.map((entry) => entry.id), [exampleId]);
      }
    }
  });

  await t.test("local material saves after publication go live without a review hold", async () => {
    const beforeSave = await read();
    const proposed = { ...schema, entries: [{ ...schema.entries[0], content: "Revised local lore" }] };
    const thumbnailUrl = "https://example.invalid/local-replacement.webp";
    const response = await app.request(`/api/worlds/${worldId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-Test-User": ownerId },
      body: JSON.stringify({ schema: proposed, thumbnailUrl, baseUpdatedAt: beforeSave.updatedAt!.toISOString() }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    const body = await response.json() as { data: Record<string, unknown> };
    assert.equal(body.data.heldForReview, undefined);
    assert.equal(body.data.pendingEdit, undefined);
    const saved = await read();
    assert.deepEqual(saved.schema, proposed);
    assert.equal(saved.thumbnailUrl, thumbnailUrl);
    assert.equal(saved.status, "published");
    assert.equal(saved.isPublished, true);
    assert.equal(saved.publishedAt!.toISOString(), firstPublishedAt);
    assert.deepEqual(await db.select().from(worldPendingEdits).where(eq(worldPendingEdits.worldId, worldId)), []);
  });

  await t.test("hosted material saves still require review", async () => {
    runtimeEdition = "hosted";
    try {
      const live = await read();
      const proposed = { ...schema, entries: [{ ...schema.entries[0], content: "Hosted proposed lore" }] };
      const response = await app.request(`/api/worlds/${worldId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-Test-User": ownerId }, body: JSON.stringify({ schema: proposed }),
      });
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as { data: { heldForReview?: string[] } };
      assert.ok(body.data.heldForReview?.includes("entries"));
      assert.deepEqual((await read()).schema, live.schema);
      const [held] = await db.select().from(worldPendingEdits).where(eq(worldPendingEdits.worldId, worldId));
      assert.deepEqual(held!.schema, proposed);
    } finally { runtimeEdition = "local"; }
  });

  await t.test("existing edit locks and installation sharing stay in force", async () => {
    assert.deepEqual(installationSharedWorldIds(), [exampleId]);
    assert.equal(isInstallationSharedWorld(exampleId, "draft"), true);
    assert.deepEqual(await read(exampleId), originalExample);
    assert.deepEqual(await read(untouchedId), originalOther);
    assert.equal((await call({ published: true }, readerId, exampleId)).status, 403);
    await db.update(worlds).set({ editingLocked: true }).where(eq(worlds.id, worldId));
    assert.equal((await call({ published: false })).status, 403);
    assert.equal((await read()).isPublished, true);
  });

  await t.test("the owner can publish the exact saved local working copy without an admin", async () => {
    const live = await read();
    assert.ok(live.editingLocked);
    const [held] = await db.select().from(worldPendingEdits).where(eq(worldPendingEdits.worldId, worldId));
    assert.ok(held);
    const publish = (actor: string, expectedUpdatedAt: string) => app.request(`/api/worlds/${worldId}/pending/publish`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Test-User": actor },
      body: JSON.stringify({ expectedUpdatedAt }),
    });
    assert.equal((await publish(ownerId, held.updatedAt!.toISOString())).status, 403);
    await db.update(worlds).set({ editingLocked: false }).where(eq(worlds.id, worldId));

    const revised = { ...held.schema, entries: [{ ...schema.entries[0], content: "Further edits before publishing" }] };
    const save = await app.request(`/api/worlds/${worldId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-Test-User": ownerId },
      body: JSON.stringify({ schema: revised, baseUpdatedAt: live.updatedAt!.toISOString() }),
    });
    assert.equal(save.status, 200, await save.clone().text());
    const { data: { pendingEdit } } = await save.json() as { data: { pendingEdit: { updatedAt: string } } };
    assert.deepEqual((await read()).schema, live.schema, "saving a working copy must not publish it");

    for (const actor of [readerId, adminId]) assert.equal((await publish(actor, pendingEdit.updatedAt)).status, 404);
    assert.equal((await publish(ownerId, held.updatedAt!.toISOString())).status, 409);
    runtimeEdition = "hosted";
    try { assert.equal((await publish(ownerId, pendingEdit.updatedAt)).status, 404); }
    finally { runtimeEdition = "local"; }
    assert.deepEqual((await read()).schema, live.schema);

    const published = await publish(ownerId, pendingEdit.updatedAt);
    assert.equal(published.status, 200, await published.clone().text());
    assert.equal((await read()).publishedAt!.toISOString(), firstPublishedAt);
    assert.deepEqual((await read()).schema, revised);
    assert.deepEqual(await db.select().from(worldPendingEdits).where(eq(worldPendingEdits.worldId, worldId)), []);
    const history = await db.select().from(worldVersions).where(eq(worldVersions.worldId, worldId));
    assert.deepEqual(history.find((version) => version.source === "live")?.schema, revised);
    assert.equal((await publish(ownerId, pendingEdit.updatedAt)).status, 409);
  });
});
