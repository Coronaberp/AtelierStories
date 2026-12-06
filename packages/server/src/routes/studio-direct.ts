import { createHash } from "node:crypto";
import { Hono, type Context } from "hono";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { z } from "zod";
import { db } from "../db/index.js";
import { messages, playSessions, user, worlds } from "../db/schema.js";
import { authMiddleware } from "../middleware/auth.js";
import type { AppEnv, SessionUser } from "../lib/types.js";
import { resolveWorkingSchema, writeStudioWorldSchema } from "../lib/pending-edit.js";
import { assertWorldEditable } from "../lib/world-edit-lock.js";
import { normalizeGameState } from "../lib/game-state.js";
import { resolveStudioNsfwProvider } from "../lib/studio-nsfw-provider.js";
import { resolveStoryProviderForModel } from "../lib/story-provider.js";
import {
  buildDirectRehearsal, cleanDirectReply, directAuthorMessages, DirectError, directRuleId, parseDirectProposal,
  projectDirectProposal, runDirectModel, validateDirectWorld, type DirectProposal,
} from "../lib/studio-direct.js";

export const studioDirectRoutes = new Hono<AppEnv>();
studioDirectRoutes.use("/*", authMiddleware);

const id = z.string().min(1).max(160);
const selection = z.object({
  worldId: id, sessionId: id, turnId: id.optional(), messageId: id.optional(),
  passage: z.string().trim().min(1).max(20_000),
});
const change = z.object({ draftId: id });
const conditionSchema = z.object({ variableId: id, value: z.boolean() });
type Selection = z.infer<typeof selection>;
type SavedProposal = {
  id: string; kind: "conditional" | "constant"; name: string;
  instruction: string; interpretation: string; trigger: string; enabled: true;
};
type Draft = {
  id: string; userId: string; selection: Selection; worldHash: string; turnHash: string; instruction: string;
  plan: DirectProposal; expiresAt: number; compared: boolean; busy?: boolean; saved?: SavedProposal;
};

const drafts = new Map<string, Draft>();
const DRAFT_LIFETIME = 30 * 60_000;
const MAX_PENDING_DRAFTS = 128;
const HISTORY_LIMIT = 20;

function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

const missing = () => new DirectError("The owned Studio playtest or selected reply could not be found.", 404);
const stale = () => new DirectError("The card or selected playtest reply changed. Interpret the passage again before applying.", 409);

async function loadMaterial(ownerId: string, worldId: string, sessionId: string) {
  const [row] = await db.select({
    worldId: worlds.id, name: worlds.name, schema: worlds.schema, status: worlds.status, locked: worlds.editingLocked,
    persona: playSessions.sessionPersona, personaControlMode: playSessions.personaControlMode,
  }).from(playSessions).innerJoin(worlds, eq(playSessions.worldId, worlds.id)).where(and(
    eq(playSessions.id, sessionId), eq(playSessions.userId, ownerId), eq(playSessions.ephemeral, true),
    eq(worlds.id, worldId), eq(worlds.creatorId, ownerId),
  )).limit(1);
  if (!row) throw missing();
  await assertWorldEditable(worldId, row.locked);
  const raw = await resolveWorkingSchema(row.worldId, row.status, row.schema);
  return { ...row, raw, world: migrateWorldDefinition(raw as unknown as WorldDefinition) };
}

async function loadAnchor(ownerId: string, input: Selection) {
  const material = await loadMaterial(ownerId, input.worldId, input.sessionId);
  const turnId = input.turnId ?? input.messageId;
  if (!turnId) throw new DirectError("Select a completed playtest reply first.", 400);
  const [turn] = await db.select({
    id: messages.id, content: messages.content, createdAt: messages.createdAt, swipes: messages.swipes,
    activeSwipe: messages.activeSwipeIndex, state: messages.stateSnapshot,
  }).from(messages).where(and(
    eq(messages.id, turnId), eq(messages.sessionId, input.sessionId),
    eq(messages.role, "assistant"), eq(messages.status, "complete"),
  )).limit(1);
  if (!turn?.createdAt) throw missing();
  const offset = turn.content.indexOf(input.passage);
  if (offset < 0) throw new DirectError("The selected text differs from the saved playtest reply. Select it again.", 409);
  return {
    material, turn, createdAt: turn.createdAt, prefix: turn.content.slice(0, offset).trim(),
    hash: fingerprint([turn.id, turn.content, turn.activeSwipe]),
  };
}

function ownedDraft(ownerId: string, draftId: string) {
  const draft = drafts.get(draftId);
  if (!draft || draft.userId !== ownerId || draft.expiresAt < Date.now()) {
    throw new DirectError("This Direct draft expired. Interpret the passage again.", 404);
  }
  if (draft.busy) throw new DirectError("This Direct draft already has an action in progress.", 409);
  return draft;
}

async function draftAnchor(draft: Draft) {
  const anchor = await loadAnchor(draft.userId, draft.selection);
  if (anchor.hash !== draft.turnHash || fingerprint(anchor.material.raw) !== draft.worldHash) throw stale();
  return anchor;
}

async function loadRehearsalAnchor(sessionId: string, anchor: Awaited<ReturnType<typeof loadAnchor>>) {
  const rows = await db.select({
    role: messages.role, content: messages.content, state: messages.stateSnapshot,
  }).from(messages).where(and(
    eq(messages.sessionId, sessionId), eq(messages.status, "complete"),
    or(lt(messages.createdAt, anchor.createdAt), and(eq(messages.createdAt, anchor.createdAt), lt(messages.id, anchor.turn.id))),
  )).orderBy(desc(messages.createdAt), desc(messages.id)).limit(HISTORY_LIMIT);
  const prior = rows.find(row => row.role === "assistant" && row.state)?.state;
  const swipe = anchor.turn.swipes?.[anchor.turn.activeSwipe ?? 0];
  const rawState = swipe?.generationState ?? prior ?? (rows.length === 0 ? swipe?.stateSnapshot ?? anchor.turn.state : null);
  if (!rawState) throw new DirectError("This passage’s playtest snapshot has expired. Select a more recent reply.", 409);
  const history = rows.reverse().map(({ role, content }) => ({ role, content }));
  if (anchor.prefix) history.push({ role: "assistant", content: anchor.prefix });
  return { rawState, history };
}

async function resolveDirectConnection(ownerId: string, rehearsal = false) {
  const [account] = await db.select({ preferences: user.preferences }).from(user).where(eq(user.id, ownerId)).limit(1);
  const prefs = account?.preferences;
  const studio = prefs?.studioEndpoint as { source?: unknown; profileId?: unknown } | undefined;
  const setup = "Select the same linked OpenDesign profile for Story, NSFW, and Little Idot in Settings → AI config.";
  if (studio?.source !== "profile" || typeof studio.profileId !== "string" || !studio.profileId
    || prefs?.activeApiKeyId !== studio.profileId || prefs?.nsfwApiKeyId !== studio.profileId) {
    throw new DirectError(setup, 409, "DIRECT_PROFILE_REQUIRED");
  }
  const connection = await resolveStudioNsfwProvider(ownerId);
  if (!connection?.isByok || connection.profileId !== studio.profileId) {
    throw new DirectError(setup, 409, "DIRECT_PROFILE_REQUIRED");
  }
  if (!rehearsal) return { connection, outputLanguage: prefs?.studioOutputLanguage };
  const story = await resolveStoryProviderForModel(ownerId, connection.model, { forcePrivate: true });
  if (!story?.isByok || story.profileId !== connection.profileId || story.model !== connection.model) {
    throw new DirectError(setup, 409, "DIRECT_PROFILE_REQUIRED");
  }
  return { connection: story, outputLanguage: prefs?.studioOutputLanguage };
}

function aliases(actor: SessionUser, material: Awaited<ReturnType<typeof loadMaterial>>) {
  return [actor.username, actor.displayUsername, actor.name, actor.email, material.persona?.persona?.name];
}

function responseWorld(material: Awaited<ReturnType<typeof loadMaterial>>, schema = material.raw) {
  return { id: material.worldId, name: material.name, status: material.status, schema };
}

async function persist(ownerId: string, material: Awaited<ReturnType<typeof loadMaterial>>, world: WorldDefinition) {
  validateDirectWorld(world);
  const schema = world as unknown as Record<string, unknown>;
  try {
    await writeStudioWorldSchema({ creatorId: ownerId, worldId: material.worldId, schema, expectedSchema: material.raw });
  } catch (error) {
    if (error instanceof Error && error.message === "STALE_STUDIO_WORLD_SCHEMA") throw stale();
    throw error;
  }
  return responseWorld(material, schema);
}

function action<Schema extends z.ZodTypeAny>(schema: Schema, run: (input: z.infer<Schema>, actor: SessionUser, signal: AbortSignal) => Promise<object>) {
  return async (c: Context<AppEnv>) => {
    const actor = c.get("user");
    if (actor.isSuspended || actor.isBanned) return c.json({ error: "This account cannot use Studio Direct." }, 403);
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Check the selected passage and Direct action fields." }, 400);
    try {
      return c.json(await run(parsed.data, actor, c.req.raw.signal));
    } catch (error) {
      if (error instanceof DirectError) return c.json({ error: error.message, code: error.code }, error.status);
      throw error;
    }
  };
}

studioDirectRoutes.post("/interpret", action(selection.extend({ instruction: z.string().trim().min(1).max(2500) }), async (input, actor, signal) => {
  const anchor = await loadAnchor(actor.id, input);
  const { material, turn } = anchor;
  const { connection, outputLanguage } = await resolveDirectConnection(actor.id);
  const snapshot = turn.swipes?.[turn.activeSwipe ?? 0]?.stateSnapshot ?? turn.state;
  const openingId = typeof snapshot?.activeGreetingId === "string" ? snapshot.activeGreetingId : undefined;
  const prompt = await directAuthorMessages({ world: material.world, ownerId: actor.id,
    passage: input.passage, instruction: input.instruction, outputLanguage, openingId });
  const plan = parseDirectProposal(await runDirectModel({ ...connection, messages: prompt,
    signal, aliases: aliases(actor, material), world: material.world, maxTokens: 1600 }));
  const now = Date.now();
  for (const [key, draft] of drafts) if (draft.expiresAt < now) drafts.delete(key);
  if (drafts.size >= MAX_PENDING_DRAFTS) throw new DirectError("Studio Direct has too many open drafts. Retry in a moment.", 429);
  const draftId = crypto.randomUUID();
  drafts.set(draftId, {
    id: draftId, userId: actor.id, selection: input, plan, instruction: input.instruction, compared: false,
    turnHash: anchor.hash, worldHash: fingerprint(material.raw), expiresAt: now + DRAFT_LIFETIME,
  });
  const { interpretation, beforeLabel, afterLabel, question } = plan;
  return { draft: { id: draftId, interpretation, beforeLabel, afterLabel, question } };
}));

studioDirectRoutes.post("/compare", action(change.extend({ question: z.string().trim().min(1).max(3000) }), async (input, actor, signal) => {
  const draft = ownedDraft(actor.id, input.draftId);
  if (draft.saved) throw stale();
  draft.busy = true;
  try {
    const anchor = await draftAnchor(draft);
    const { material } = anchor;
    const { rawState, history } = await loadRehearsalAnchor(draft.selection.sessionId, anchor);
    const { connection } = await resolveDirectConnection(actor.id, true);
    const adapted = projectDirectProposal(material.world, draft.id, draft.plan);
    const run = async (after: boolean, forkSignal: AbortSignal) => {
      const conditional = draft.plan.kind === "conditional";
      const world = conditional || after ? adapted : material.world;
      const state = normalizeGameState(world, rawState);
      const rule = directRuleId(draft.id);
      if (conditional) state.variables[rule] = after;
      const prompt = buildDirectRehearsal({ world, state, history, question: input.question,
        model: connection.model, persona: material.persona?.persona, personaControlMode: material.personaControlMode,
        assumedEvent: conditional && after ? draft.plan.trigger : undefined });
      if ((conditional || after) && !prompt.activeRuleIds.includes(rule + (after ? "-after" : "-before"))) {
        throw new DirectError("The proposed condition did not activate in the Jelavu engine.", 422);
      }
      const text = cleanDirectReply(await runDirectModel({ ...connection, world, messages: prompt.messages,
        signal: forkSignal, maxTokens: 1000, aliases: aliases(actor, material) }), world);
      return { label: after ? draft.plan.afterLabel : draft.plan.beforeLabel, text, activeRuleIds: prompt.activeRuleIds };
    };
    const fork = new AbortController();
    let before, after;
    try {
      [before, after] = await Promise.all([false, true].map(value => run(value, AbortSignal.any([signal, fork.signal]))));
    } finally {
      fork.abort();
    }
    await draftAnchor(draft);
    draft.compared = true;
    return { before, after, canSave: true, question: input.question };
  } finally {
    draft.busy = false;
  }
}));

studioDirectRoutes.post("/save", action(change, async (input, actor) => {
  const draft = ownedDraft(actor.id, input.draftId);
  if (draft.saved) {
    const material = await loadMaterial(actor.id, draft.selection.worldId, draft.selection.sessionId);
    return { saved: draft.saved, world: responseWorld(material) };
  }
  if (!draft.compared) throw new DirectError("Rehearse the two situations before applying the direction.", 409);
  draft.busy = true;
  try {
    const { material } = await draftAnchor(draft);
    const world = await persist(actor.id, material, projectDirectProposal(material.world, draft.id, draft.plan));
    draft.saved = {
      id: draft.id, kind: draft.plan.kind, name: draft.plan.name, instruction: draft.instruction,
      interpretation: draft.plan.interpretation, trigger: draft.plan.trigger, enabled: true,
    };
    return { saved: draft.saved, world };
  } finally {
    draft.busy = false;
  }
}));

studioDirectRoutes.post("/capture", action(selection.extend({
  kind: z.enum(["opening", "ending"]), name: z.string().trim().min(1).max(160),
  condition: conditionSchema.nullish(),
}), async (input, actor) => {
  const { material, turn } = await loadAnchor(actor.id, input);
  const world = material.world;
  const condition = input.kind === "ending" ? input.condition ?? null : null;
  if (condition && !world.variables.some(variable => variable.type === "boolean" && variable.id === condition.variableId)) {
    throw new DirectError("Choose a Boolean variable from this world for the ending.", 422);
  }
  const captureId = `direct-${input.kind}-${fingerprint([input.worldId, input.sessionId, turn.id, input.passage, input.name, condition]).slice(0, 24)}`;
  const saved = { id: captureId, kind: input.kind, name: input.name, enabled: input.kind === "opening" || !!condition, condition };
  if (world.entries.some(entry => entry.id === captureId) || world.endings?.some(ending => ending.id === captureId)) {
    return { saved, world: responseWorld(material) };
  }
  const proposed: WorldDefinition = input.kind === "opening"
    ? { ...world, entries: [...world.entries, { id: captureId, name: input.name, role: "greeting", section: "system-presets",
      position: Math.max(0, ...world.entries.filter(entry => entry.role === "greeting").map(entry => entry.position)) + 1,
      content: input.passage, enabled: true, alwaysSend: true, keywords: [], conditions: [], conditionLogic: "all" }] }
    : { ...world, endings: [...(world.endings ?? []), { id: captureId, name: input.name, enabled: saved.enabled,
      priority: 0, routeIds: [], conditions: condition ? [{ ...condition, operator: "eq" }] : [],
      conditionLogic: "all", allowUnconditional: false, outcome: input.name, mode: "authored", prose: input.passage, guidance: "" }] };
  return { saved, world: await persist(actor.id, material, proposed) };
}));
