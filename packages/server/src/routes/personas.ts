import { z } from "zod";
import { loadSessionWorldDef } from "../lib/world-def-cache.js";
import { stream } from "hono/streaming";
import { Hono } from "hono";
import { and, eq, getTableColumns, notExists, sql } from "drizzle-orm";
import type { AppEnv } from "../lib/types.js";
import { authMiddleware } from "../middleware/auth.js";
import { rateLimitMiddleware } from "../middleware/rate-limit.js";
import { db, readOwn } from "../db/index.js";
import { user, worlds, userPersonas, userWorldPersonas } from "../db/schema.js";
import { MAX_PERSONA_NAME, MAX_PERSONA_APPEARANCE, MAX_PERSONA_PERSONALITY, MAX_PERSONA_BACKSTORY, MAX_PERSONA_NOTE, personaSpritesSchema } from "@yumina/shared";

import { setAccountPersona } from "../lib/resolve-persona.js";
import { getScenePersona, scenePersonaLinks } from "../lib/persona-selection.js";
import { personaEntriesSchema } from "@yumina/shared";

import { adaptStoryPersona, storyPersonaRequest } from "../lib/adapt-story-persona.js";
import { resolveStudioReferenceVisionProvider } from "../lib/studio-nsfw-provider.js";

export const personaRoutes = new Hono<AppEnv>();

personaRoutes.post("/story-preview", authMiddleware, rateLimitMiddleware("content-creation"), async c => {
  const input = storyPersonaRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "The story or persona details could not be read." }, 400);
  const endpoint = await resolveStudioReferenceVisionProvider(c.get("user").id);
  if (!endpoint) return c.json({ error: "Configure an NSFW model in AI settings to generate a story version." }, 409);
  // Whitespace is valid before a JSON document and keeps the proxy connection
  // active while the model prepares a longer persona comparison.
  c.header("Content-Type", "application/json; charset=utf-8");
  c.header("Cache-Control", "no-store, no-transform");
  return stream(c, async output => {
    const disconnected = new AbortController();
    output.onAbort(() => disconnected.abort());
    const signal = AbortSignal.any([disconnected.signal, c.req.raw.signal]);
    await output.write(" ");
    const heartbeat = setInterval(() => { void output.write(" ").catch(() => disconnected.abort()); }, 5000);
    try {
      const data = await adaptStoryPersona(endpoint.provider, endpoint.model, input.data, signal);
      await output.write(JSON.stringify({ data }));
    } catch {
      if (!disconnected.signal.aborted) await output.write(JSON.stringify({ error: "Could not generate a story version. Try again or use your original." }));
    } finally {
      clearInterval(heartbeat);
    }
  });
});

// List current user's personas
personaRoutes.get("/", authMiddleware, async (c) => {
  const currentUser = c.get("user");
  const rd = await readOwn(currentUser.id);
  const rows = await rd
    .select({ ...getTableColumns(userPersonas), sceneScoped: sql<boolean>`exists (${scenePersonaLinks(rd)})` })
    .from(userPersonas)
    .where(eq(userPersonas.userId, currentUser.id))
    .orderBy(userPersonas.createdAt);
  return c.json({ data: rows });
});

// Compatibility for older clients: worlds now follow the profile selection.
personaRoutes.get("/binding/:worldId", authMiddleware, async (c) => {
  return c.json({ data: { personaId: null } });
});
personaRoutes.put("/binding/:worldId", authMiddleware, async (c) => {
  // A stale client must not show a successful selection that generation ignores.
  const body: unknown = await c.req.json().catch(() => null);
  const personaId = body && typeof body === "object" && "personaId" in body ? body.personaId : undefined;
  if (typeof personaId !== "string") return c.json({ error: "Invalid persona ID" }, 400);
  const result = await setAccountPersona(c.get("user").id, personaId);
  if (result.error) return c.json({ error: result.error }, 404);
  return c.json({ data: { worldId: c.req.param("worldId"), personaId } });
});
personaRoutes.delete("/binding/:worldId", authMiddleware, async (c) => {
  const currentUser = c.get("user");
  const worldId = c.req.param("worldId");
  await db.delete(userWorldPersonas).where(and(
    eq(userWorldPersonas.userId, currentUser.id), eq(userWorldPersonas.worldId, worldId),
  ));
  return c.json({ data: { worldId, personaId: null } });
});

personaRoutes.get("/story-version/:worldId", authMiddleware, async c => {
  const persona = await getScenePersona(c.get("user").id, c.req.param("worldId"));
  return c.json({ data: { personaId: persona?.id ?? null, personaName: persona?.name ?? null } });
});

// Get single persona
personaRoutes.get("/:id", authMiddleware, async (c) => {
  const currentUser = c.get("user");
  const id = c.req.param("id");
  const rd = await readOwn(currentUser.id);
  const [row] = await rd
    .select()
    .from(userPersonas)
    .where(and(eq(userPersonas.id, id), eq(userPersonas.userId, currentUser.id)));
  if (!row) return c.json({ error: "Not found" }, 404);
  return c.json({ data: row });
});

// Create persona
personaRoutes.post("/", authMiddleware, rateLimitMiddleware("content-creation"), async (c) => {
  const currentUser = c.get("user");
  const body = await c.req.json<{
    startingStats?: unknown;
    storyWorldId?: string;
    id?: string;
    name: string;
    avatarUrl?: string;
    appearance?: string;
    personality?: string;
    backstory?: string;
    note?: string;
    entries?: unknown;
    sprites?: unknown;
  }>();

  // Older open review dialogs submit the source row along with the edited identity.
  // Discard its database metadata; ownership and activation come from the server.
  if (typeof body.id === "string") {
    for (const field of ["id", "userId", "isActive", "createdAt", "updatedAt"]) Reflect.deleteProperty(body, field);
  }
  if (body.storyWorldId !== undefined && (typeof body.storyWorldId !== "string" || !body.storyWorldId)) return c.json({ error: "Invalid card" }, 400);
  if (Object.keys(body).some(key => !["startingStats", "storyWorldId", "name", "avatarUrl", "appearance", "personality", "backstory", "note", "entries", "sprites"].includes(key))) return c.json({ error: "Personas contain identity details only; status values are not allowed" }, 400);

  if (!body.name?.trim()) {
    return c.json({ error: "Name is required" }, 400);
  }
  if (body.name.length > MAX_PERSONA_NAME) {
    return c.json({ error: `Name must be ${MAX_PERSONA_NAME} characters or fewer` }, 400);
  }
  if (body.appearance && body.appearance.length > MAX_PERSONA_APPEARANCE) {
    return c.json({ error: `Appearance must be ${MAX_PERSONA_APPEARANCE} characters or fewer` }, 400);
  }
  if (body.personality && body.personality.length > MAX_PERSONA_PERSONALITY) {
    return c.json({ error: `Personality must be ${MAX_PERSONA_PERSONALITY} characters or fewer` }, 400);
  }
  if (body.backstory && body.backstory.length > MAX_PERSONA_BACKSTORY) {
    return c.json({ error: `Backstory must be ${MAX_PERSONA_BACKSTORY} characters or fewer` }, 400);
  }
  if (body.note && body.note.length > MAX_PERSONA_NOTE) {
    return c.json({ error: `Note must be ${MAX_PERSONA_NOTE} characters or fewer` }, 400);
  }

  const entries = personaEntriesSchema.safeParse(body.entries ?? []);
  if (!entries.success) return c.json({ error: "Invalid persona entries" }, 400);
  const sprites = personaSpritesSchema.safeParse(body.sprites === undefined ? {} : body.sprites);
  if (!sprites.success) return c.json({ error: "Invalid persona sprites" }, 400);

  const worldId = body.storyWorldId;
  if (worldId && !(await db.select({ id: worlds.id }).from(worlds).where(eq(worlds.id, worldId)).limit(1)).length) return c.json({ error: "Card not found" }, 404);
  const parsedStats = z.record(z.string(), z.union([z.number().finite(), z.string().max(100), z.boolean()])).safeParse(body.startingStats ?? {});
  if (!parsedStats.success || Object.keys(parsedStats.data).length > 100 || (!worldId && Object.keys(parsedStats.data).length)) return c.json({ error: "Invalid starting stats" }, 400);
  const definition = worldId ? await loadSessionWorldDef(worldId, currentUser.id) : null;
  const startingStats = Object.fromEntries(Object.entries(parsedStats.data).filter(([id, value]) => {
    const v = definition?.variables.find(variable => variable.id === id);
    return v && !v.internal && v.aiAccess !== "none" && typeof value === v.type
      && (typeof value !== "number" || value >= (v.min ?? -Infinity) && value <= (v.max ?? Infinity))
      && (typeof value !== "string" || !v.enumValues?.length || v.enumValues.includes(value));
  }));
  const created = await db.transaction(async tx => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, currentUser.id)).for("update");
    if (worldId) {
      const [saved] = await tx.select({ persona: userPersonas }).from(userWorldPersonas)
        .innerJoin(userPersonas, eq(userPersonas.id, userWorldPersonas.personaId))
        .where(and(eq(userWorldPersonas.userId, currentUser.id), eq(userWorldPersonas.worldId, worldId)));
      if (saved) return saved.persona;
    }
    // A scene version is never the account's default.
    const existing = worldId ? [] : await tx.select({ id: userPersonas.id }).from(userPersonas)
      .where(and(eq(userPersonas.userId, currentUser.id), notExists(scenePersonaLinks(tx)))).limit(1);

    const [created] = await tx
      .insert(userPersonas)
      .values({
        userId: currentUser.id,
        name: body.name.trim(),
        avatarUrl: body.avatarUrl ?? null,
        appearance: body.appearance ?? null,
        personality: body.personality ?? null,
        backstory: body.backstory ?? null,
        note: body.note ?? null,
        entries: entries.data,
        sprites: sprites.data,
        isActive: !worldId && existing.length === 0,
      })
      .returning();

    if (worldId) await tx.insert(userWorldPersonas).values({ userId: currentUser.id, worldId, personaId: created!.id, startingStats });
    return created!;
  });
  return c.json({ data: { ...created, sceneScoped: Boolean(worldId) } }, 201);
});

// Update persona
personaRoutes.patch("/:id", authMiddleware, async (c) => {
  const currentUser = c.get("user");
  const id = c.req.param("id");
  const body = await c.req.json<{
    name?: string;
    avatarUrl?: string | null;
    appearance?: string | null;
    personality?: string | null;
    backstory?: string | null;
    note?: string | null;
    entries?: unknown;
    sprites?: unknown;
  }>();

  if (Object.keys(body).some(key => !["name", "avatarUrl", "appearance", "personality", "backstory", "note", "entries", "sprites"].includes(key))) return c.json({ error: "Personas contain identity details only; status values are not allowed" }, 400);

  if (body.name !== undefined && !body.name.trim()) {
    return c.json({ error: "Name cannot be empty" }, 400);
  }
  if (body.name !== undefined && body.name.length > MAX_PERSONA_NAME) {
    return c.json({ error: `Name must be ${MAX_PERSONA_NAME} characters or fewer` }, 400);
  }
  if (body.appearance !== undefined && body.appearance !== null && body.appearance.length > MAX_PERSONA_APPEARANCE) {
    return c.json({ error: `Appearance must be ${MAX_PERSONA_APPEARANCE} characters or fewer` }, 400);
  }
  if (body.personality !== undefined && body.personality !== null && body.personality.length > MAX_PERSONA_PERSONALITY) {
    return c.json({ error: `Personality must be ${MAX_PERSONA_PERSONALITY} characters or fewer` }, 400);
  }
  if (body.backstory !== undefined && body.backstory !== null && body.backstory.length > MAX_PERSONA_BACKSTORY) {
    return c.json({ error: `Backstory must be ${MAX_PERSONA_BACKSTORY} characters or fewer` }, 400);
  }
  if (body.note !== undefined && body.note !== null && body.note.length > MAX_PERSONA_NOTE) {
    return c.json({ error: `Note must be ${MAX_PERSONA_NOTE} characters or fewer` }, 400);
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.entries !== undefined) {
    const entries = personaEntriesSchema.safeParse(body.entries);
    if (!entries.success) return c.json({ error: "Invalid persona entries" }, 400);
    updates.entries = entries.data;
  }
  if (body.sprites !== undefined) {
    const sprites = personaSpritesSchema.safeParse(body.sprites);
    if (!sprites.success) return c.json({ error: "Invalid persona sprites" }, 400);
    updates.sprites = sprites.data;
  }
  if (body.name !== undefined) updates.name = body.name.trim();
  if (body.avatarUrl !== undefined) updates.avatarUrl = body.avatarUrl;
  if (body.appearance !== undefined) updates.appearance = body.appearance;
  if (body.personality !== undefined) updates.personality = body.personality;
  if (body.backstory !== undefined) updates.backstory = body.backstory;
  if (body.note !== undefined) updates.note = body.note;

  const [updated] = await db
    .update(userPersonas)
    .set(updates)
    .where(and(eq(userPersonas.id, id), eq(userPersonas.userId, currentUser.id)))
    .returning();

  if (!updated) return c.json({ error: "Not found" }, 404);
  return c.json({ data: updated });
});

// Delete persona
personaRoutes.delete("/:id", authMiddleware, async (c) => {
  const currentUser = c.get("user");
  const id = c.req.param("id");

  const [deleted] = await db
    .delete(userPersonas)
    .where(and(eq(userPersonas.id, id), eq(userPersonas.userId, currentUser.id)))
    .returning();

  if (!deleted) return c.json({ error: "Not found" }, 404);

  // If deleted persona was active, activate the first remaining one
  if (deleted.isActive) {
    const [first] = await db
      .select({ id: userPersonas.id })
      .from(userPersonas)
      .where(eq(userPersonas.userId, currentUser.id))
      .orderBy(userPersonas.createdAt)
      .limit(1);
    if (first) {
      await db
        .update(userPersonas)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(userPersonas.id, first.id));
    }
  }

  return c.json({ data: { id } });
});

// Both settings and in-chat choices update the same account selection.
personaRoutes.post("/deactivate", authMiddleware, async (c) => {
  await setAccountPersona(c.get("user").id, null);
  return c.json({ data: { activeId: null } });
});

personaRoutes.post("/:id/activate", authMiddleware, async (c) => {
  const id = c.req.param("id");
  const result = await setAccountPersona(c.get("user").id, id);
  if (result.error) return c.json({ error: "Not found" }, 404);
  return c.json({ data: { id } });
});
