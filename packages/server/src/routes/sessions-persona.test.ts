import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { playSessions, user, worlds, userWorldPersonas, userPersonas } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { sessionRoutes } from "./sessions.js";
import type { personaIdentityReceipt } from "../lib/persona-metadata.js";
type IdentityResponse = { data: ReturnType<typeof personaIdentityReceipt> & { persona?: null } };

after(async () => { const client = (db as unknown as { $client: { closed?: boolean; close(): Promise<void> } }).$client; if (!client.closed) await client.close(); });

test("session HTTP selection, conflict and reload keep one identity and reject disabling", async () => {
  const uid = crypto.randomUUID();
  const [account] = await db.insert(user).values({ id: uid, name: "Account", username: `u${uid}`, email: `${uid}@test.local` }).returning();
  // Replace only proof of login; real ownership middleware, routes and DB run.
  const login = mock.method(auth.api, "getSession", async () => ({ user: account, session: { id: "test-login", userId: uid, expiresAt: new Date(Date.now() + 60000) } }));
  const request = (path: string, method = "GET", body?: object) => sessionRoutes.request(path, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    const [world] = await db.insert(worlds).values({ creatorId: uid, name: "Test", schema: { name: "Test", entries: [], variables: [{ id: "wealth", name: "Crowns", type: "number", defaultValue: 100 }], firstMessage: "Hello {{user}}" } }).returning();
    const [a, b] = await db.insert(userPersonas).values([{ userId: uid, name: "A", isActive: true, note: "SECRET" }, { userId: uid, name: "B", appearance: "B appearance", entries: [{ title: "Title", content: "Public" }] }]).returning();
    const created = await request("/", "POST", { worldId: world!.id, ephemeral: true });
    assert.equal(created.status, 201, await created.clone().text());
    const { data: initial } = await created.json() as IdentityResponse;
    assert.equal(initial.sessionPersona.persona?.id, a!.id);
    assert.equal(initial.personaLocked, true);
    assert.equal(initial.state.metadata.personaName, "A");
    const id = initial.id;
    await db.insert(userWorldPersonas).values({ userId: uid, worldId: world!.id, personaId: b!.id, startingStats: { wealth: 2000000000 } });
    const replay = await request("/", "POST", { worldId: world!.id, ephemeral: true });
    assert.equal(replay.status, 201, await replay.clone().text());
    const { data: defaultSave } = await replay.json() as IdentityResponse;
    assert.equal(defaultSave.sessionPersona.persona?.id, b!.id);
    assert.equal((defaultSave.state as unknown as { variables: { wealth: number } }).variables.wealth, 2000000000);
    const explicit = await request("/", "POST", { worldId: world!.id, ephemeral: true, personaSelection: { kind: "player", id: a!.id } });
    assert.equal(explicit.status, 201, await explicit.clone().text());
    const { data: sceneSave } = await explicit.json() as IdentityResponse;
    assert.equal(sceneSave.sessionPersona.persona?.id, a!.id);
    const loadedOverride = await request(`/${sceneSave.id}`);
    assert.equal(loadedOverride.status, 200, await loadedOverride.clone().text());
    assert.equal((await loadedOverride.json() as IdentityResponse).data.sessionPersona.persona?.id, a!.id);
    const accountOverride = await request("/", "POST", { worldId: world!.id, ephemeral: true, personaSelection: { kind: "account" } });
    assert.equal(accountOverride.status, 201, await accountOverride.clone().text());
    assert.equal((await accountOverride.json() as IdentityResponse).data.sessionPersona.selection?.kind, "account");
    const wrongPersona = await request(`/${defaultSave.id}/persona-selection`, "PUT", { selection: { kind: "player", id: a!.id } });
    assert.equal(wrongPersona.status, 409);
    assert.equal((await wrongPersona.json() as { error: string }).error, "This scene uses its own persona");
    const [otherWorld] = await db.insert(worlds).values({ creatorId: uid, name: "Other", schema: { name: "Other", entries: [], variables: [] } }).returning();
    const foreignScenePersona = await request("/", "POST", { worldId: otherWorld!.id, ephemeral: true, personaSelection: { kind: "player", id: b!.id } });
    assert.equal(foreignScenePersona.status, 404);

    await db.update(playSessions).set({ sessionPersona: initial.sessionPersona }).where(eq(playSessions.id, sceneSave.id));
    const repairedOpening = await request(`/${sceneSave.id}`);
    assert.equal(repairedOpening.status, 200, await repairedOpening.clone().text());
    assert.equal((await repairedOpening.json() as IdentityResponse).data.sessionPersona.persona?.id, b!.id);
    await db.update(playSessions).set({ sessionPersona: { ...initial.sessionPersona, started: true } }).where(eq(playSessions.id, sceneSave.id));
    const historic = await request(`/${sceneSave.id}`);
    assert.equal((await historic.json() as IdentityResponse).data.sessionPersona.persona?.id, a!.id);

    const put = await request(`/${id}/persona-lock`, "PUT", { locked: true, personaId: b!.id, expectedVersion: "" });
    assert.equal(put.status, 200);
    const { data: receipt } = await put.json() as IdentityResponse;
    assert.equal(receipt.sessionPersona.persona?.id, b!.id);
    assert.equal(receipt.state.metadata.personaAppearance, "B appearance");
    assert.ok(receipt.sessionPersona.selectionVersion);
    assert.equal((await request(`/${id}/persona-lock`, "PUT", { locked: true, personaId: a!.id, expectedVersion: "" })).status, 409);
    const loaded = await request(`/${id}`);
    assert.equal(loaded.status, 200);
    const { data: reloaded } = await loaded.json() as IdentityResponse;
    assert.equal((reloaded.state as unknown as { variables: { wealth: number } }).variables.wealth, 2000000000);
    assert.deepEqual(reloaded.sessionPersona, receipt.sessionPersona);
    for (const [key, value] of Object.entries(receipt.state.metadata)) assert.deepEqual(reloaded.state.metadata[key], value);
    const none = await request(`/${id}/persona`, "PUT", { personaId: null, expectedVersion: receipt.sessionPersona.selectionVersion });
    assert.equal(none.status, 400);
    const unlock = await request(`/${id}/persona-lock`, "PUT", { locked: false, expectedVersion: receipt.sessionPersona.selectionVersion });
    assert.equal(unlock.status, 400);
    const { data: preserved } = await (await request(`/${id}`)).json() as IdentityResponse;
    assert.deepEqual(preserved.sessionPersona, receipt.sessionPersona);
    assert.equal(preserved.personaLocked, true);
    assert.ok(!JSON.stringify(preserved.sessionPersona).includes("SECRET"));
    assert.equal((await request(`/${id}/persona-lock`, "PUT", { locked: true, personaId: a!.id, expectedVersion: 2 })).status, 400);
    assert.equal((await request(`/${crypto.randomUUID()}/persona-lock`, "PUT", { locked: true, personaId: a!.id, expectedVersion: "" })).status, 404);
  } finally { login.mock.restore(); await db.delete(user).where(eq(user.id, uid)); }
});

test("creator persona expression sprites survive selection into the saved session", async () => {
  const uid = crypto.randomUUID();
  const [account] = await db.insert(user).values({ id: uid, name: "Account", username: `u${uid}`, email: `${uid}@test.local` }).returning();
  const login = mock.method(auth.api, "getSession", async () => ({ user: account, session: { id: "test-login", userId: uid, expiresAt: new Date(Date.now() + 60000) } }));
  const request = (path: string, method = "GET", body?: object) => sessionRoutes.request(path, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const sprites = { normal: "https://cdn.example/creator-normal.png", happy: "https://cdn.example/creator-happy.png" };
  try {
    const [world] = await db.insert(worlds).values({ creatorId: uid, name: "Test", schema: {
      name: "Test", entries: [], variables: [{ id: "wealth", name: "Crowns", type: "number", defaultValue: 7 }], firstMessage: "Hello {{user}}",
      personaPresets: [{ id: "creator-player", name: "Creator player", sprites, startingStats: { wealth: 0 } }],
    } }).returning();
    const created = await request("/", "POST", { worldId: world!.id, ephemeral: true });
    assert.equal(created.status, 201, await created.clone().text());
    const initial = (await created.json() as IdentityResponse).data;
    const selected = await request(`/${initial.id}/persona-selection`, "PUT", {
      selection: { kind: "preset", id: "creator-player" }, expectedVersion: initial.sessionPersona.selectionVersion,
    });
    assert.equal(selected.status, 200, await selected.clone().text());
    const receipt = (await selected.json() as IdentityResponse).data;
    const readWealth = async (id: string) => ((await (await request(`/${id}`)).json()) as { data: { state: { variables: { wealth: number } } } }).data.state.variables.wealth;
    assert.equal(await readWealth(initial.id), 0);
    const direct = await request("/", "POST", { worldId: world!.id, ephemeral: true, personaSelection: { kind: "preset", id: "creator-player" } });
    assert.equal(direct.status, 201, await direct.clone().text());
    const directId = (await direct.json() as IdentityResponse).data.id;
    assert.equal(await readWealth(directId), 0);
    const switched = await request(`/${directId}/persona-selection`, "PUT", { selection: { kind: "account" } });
    assert.equal(switched.status, 200, await switched.clone().text());
    assert.equal(await readWealth(directId), 7);
    assert.deepEqual(receipt.sessionPersona.persona?.sprites, sprites);
    const loaded = await request(`/${initial.id}`);
    assert.deepEqual(((await loaded.json() as IdentityResponse).data).sessionPersona.persona?.sprites, sprites);
  } finally { login.mock.restore(); await db.delete(user).where(eq(user.id, uid)); }
});
