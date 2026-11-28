import { and, eq, notExists, or, sql } from "drizzle-orm";
import { readStartingStats, applyStartingStats } from "./story-persona-stats.js";
import { loadSessionWorldDef } from "./world-def-cache.js";
import { GameStateManager, type GameState, personaPresetsSchema } from "@yumina/engine";
import { personaSelectionSchema, type PersonaSelection } from "@yumina/shared";
import { db } from "../db/index.js";
import { messages, playSessions, userPersonas, userWorldPersonas, worlds } from "../db/schema.js";
import { resolveSessionWorldSchema } from "./pending-edit.js";
import { captureSessionPersona, legacySessionPersona, type SessionPersona } from "./session-persona.js";
import { isInstallationSharedWorld } from "./installation-shared-worlds.js";

type Executor = Pick<typeof db, "select" | "update" | "execute">;
const sessionColumns = { worldId: playSessions.worldId, id: playSessions.id, userId: playSessions.userId, state: playSessions.state, sessionPersona: playSessions.sessionPersona, personaLocked: playSessions.personaLocked };
type Session = Pick<typeof playSessions.$inferSelect, "id" | "userId" | "state" | "sessionPersona" | "personaLocked">;
export type PersonaSelectionError = "Session not found" | "Persona not found" | "Persona selection changed" | "Persona can only be selected during the greeting" | "Each session must have one persona" | "This scene uses its own persona";
export type PersonaSelectionResult = { data: { personaLocked: boolean; sessionPersona: SessionPersona; startingVariableUpdates?: Record<string, unknown> }; error?: never } | { error: PersonaSelectionError; data?: never };

export async function canSelectSessionPersona(session: Session, executor: Executor = db): Promise<boolean> {
  if (session.sessionPersona?.started || Number(session.state?.turnCount ?? 0) > 0) return false;
  // Legacy saves have no started marker. Authored greetings have no generation model.
  const [played] = await executor.select({ id: messages.id }).from(messages).where(and(
    eq(messages.sessionId, session.id),
    or(eq(messages.role, "user"), sql`${messages.model} IS NOT NULL`),
  )).limit(1);
  return !played;
}

export function scenePersonaLinks(executor: Pick<Executor, "select">) {
  return executor.select({ id: userWorldPersonas.personaId }).from(userWorldPersonas)
    .where(and(eq(userWorldPersonas.userId, userPersonas.userId), eq(userWorldPersonas.personaId, userPersonas.id)));
}

export async function getScenePersona(userId: string, worldId: string, executor: Executor = db) {
  const [persona] = await executor.select({ id: userPersonas.id, name: userPersonas.name }).from(userWorldPersonas)
    .innerJoin(userPersonas, and(eq(userPersonas.id, userWorldPersonas.personaId), eq(userPersonas.userId, userId)))
    .where(and(eq(userWorldPersonas.userId, userId), eq(userWorldPersonas.worldId, worldId)));
  return persona;
}

export async function resolvePersonaSelection(userId: string, selection: PersonaSelection, schema?: unknown, executor: Executor = db, scenePersonaId?: string) {
  if (selection.kind === "preset") {
    const parsed = personaPresetsSchema.safeParse((schema as { personaPresets?: unknown } | undefined)?.personaPresets ?? []);
    const preset = parsed.success ? parsed.data.find(row => row.id === selection.id) : undefined;
    return preset ? { data: preset } : { error: "Persona not found" as const };
  }
  const [persona] = await executor.select().from(userPersonas).where(and(
    eq(userPersonas.userId, userId), selection.kind === "account" ? eq(userPersonas.isActive, true) : eq(userPersonas.id, selection.id),
    selection.kind === "player" && selection.id === scenePersonaId ? undefined : notExists(scenePersonaLinks(executor)),
  )).limit(1);
  if (selection.kind === "player" && !persona) return { error: "Persona not found" as const };
  return { data: persona ?? { name: "Player" } };
}

/** Bind legacy optional/follow-global saves once, without changing gameplay. */
export async function ensureSessionPersona(session: Session): Promise<Session> {
  if (session.personaLocked && session.sessionPersona?.persona) return session;
  return db.transaction(async tx => {
    const [owned] = await tx.select(sessionColumns).from(playSessions).where(and(eq(playSessions.id, session.id), eq(playSessions.userId, session.userId))).for("update");
    if (!owned || owned.personaLocked && owned.sessionPersona?.persona) return owned ?? session;
    const greeting = await canSelectSessionPersona(owned, tx);
    let persona = owned.sessionPersona?.persona ?? legacySessionPersona(owned.state).persona;
    if (!persona && greeting) persona = (await resolvePersonaSelection(owned.userId, { kind: "account" }, undefined, tx)).data ?? null;
    const sessionPersona: SessionPersona = {
      ...captureSessionPersona(persona ?? { name: "Player" }),
      selection: personaSelectionSchema.safeParse(owned.sessionPersona?.selection).data ?? { kind: "account" },
      started: !greeting,
      selectionVersion: owned.sessionPersona?.selectionVersion ?? crypto.randomUUID(),
    };
    await tx.update(playSessions).set({ personaLocked: true, sessionPersona }).where(eq(playSessions.id, session.id));
    return { ...owned, personaLocked: true, sessionPersona };
  });
}

/** All persona selection paths share the row lock with first-turn freezing. */
export async function setSessionPersonaSelection(userId: string, sessionId: string, selection: PersonaSelection, expectedVersion?: string): Promise<PersonaSelectionResult> {
  let presetSchema: unknown;
  if (selection.kind === "preset") {
    const [owned] = await db.select({ worldId: playSessions.worldId }).from(playSessions).where(and(eq(playSessions.id, sessionId), eq(playSessions.userId, userId)));
    if (!owned) return { error: "Session not found" };
    const [world] = await db.select().from(worlds).where(eq(worlds.id, owned.worldId));
    if (!world || world.status !== "published" && world.creatorId !== userId && !isInstallationSharedWorld(world.id, world.status)) return { error: "Persona not found" };
    presetSchema = await resolveSessionWorldSchema(world, userId);
  }
  return db.transaction(async tx => {
    const [owned] = await tx.select(sessionColumns).from(playSessions).where(and(eq(playSessions.id, sessionId), eq(playSessions.userId, userId))).for("update");
    if (!owned) return { error: "Session not found" };
    if (!await canSelectSessionPersona(owned, tx)) return { error: "Persona can only be selected during the greeting" };
    if (expectedVersion !== undefined && expectedVersion !== (owned.sessionPersona?.selectionVersion ?? "")) return { error: "Persona selection changed" };
    const scenePersona = await getScenePersona(userId, owned.worldId, tx);
    if (scenePersona && (selection.kind !== "player" || selection.id !== scenePersona.id)) {
      return { error: "This scene uses its own persona" };
    }
    const resolved = await resolvePersonaSelection(userId, selection, presetSchema, tx, scenePersona?.id);
    if (resolved.error) return { error: resolved.error };
    const binding: SessionPersona = {
      ...captureSessionPersona(resolved.data),
      ...(owned.sessionPersona?.explicitOpeningSelection && { explicitOpeningSelection: true }),
      selection,
      selectionVersion: crypto.randomUUID(),
    };
    const personaLocked = true;
    const previous = owned.sessionPersona?.selection?.kind === "preset" ? owned.sessionPersona.presetStartingStats ?? {} : await readStartingStats(userId, owned.worldId, owned.sessionPersona?.persona?.id, tx);
    const next = selection.kind === "preset" ? ("startingStats" in resolved.data ? resolved.data.startingStats ?? {} : {}) : await readStartingStats(userId, owned.worldId, binding.persona?.id, tx);
    if (selection.kind === "preset") binding.presetStartingStats = next;
    const keys = [...new Set([...Object.keys(previous), ...Object.keys(next)])];
    let state = owned.state;
    if (keys.length) {
      const world = await loadSessionWorldDef(owned.worldId, userId, tx);
      if (!world) throw new Error("Story definition unavailable");
      const updateOpening = (raw: Record<string, unknown>) => {
        const snapshot = raw as unknown as GameState;
        const base = new GameStateManager(world);
        const opening = world.entries.find(entry => entry.id === snapshot.activeGreetingId);
        for (const [key, value] of Object.entries(opening?.initialVariables ?? {})) base.set(key, value);
        const variables = { ...snapshot.variables };
        for (const key of Object.keys(previous)) {
          const initial = base.get(key);
          if (initial !== undefined) variables[key] = initial;
        }
        return applyStartingStats(world, { ...snapshot, variables }, next) as unknown as Record<string, unknown>;
      };
      state = updateOpening(owned.state);
      const greetings = await tx.select().from(messages).where(and(eq(messages.sessionId, sessionId), eq(messages.role, "assistant")));
      for (const greeting of greetings) await tx.update(messages).set({
        stateSnapshot: greeting.stateSnapshot && updateOpening(greeting.stateSnapshot),
        swipes: greeting.swipes?.map(swipe => swipe.stateSnapshot ? { ...swipe, stateSnapshot: updateOpening(swipe.stateSnapshot) } : swipe),
      }).where(eq(messages.id, greeting.id));
    }
    await tx.update(playSessions).set({ state, personaLocked, sessionPersona: binding, updatedAt: new Date() }).where(eq(playSessions.id, sessionId));
    const variables = state.variables as Record<string, unknown> | undefined;
    return { data: { personaLocked, sessionPersona: binding, ...(keys.length && variables ? { startingVariableUpdates: Object.fromEntries(keys.map(key => [key, variables[key]])) } : {}) } };
  });
}

/** Update older greeting-only saves through the regular selection transaction. */
export async function upgradeOpeningScenePersona<T extends Session & { worldId: string }>(session: T): Promise<T> {
  if (session.sessionPersona?.explicitOpeningSelection || session.sessionPersona?.started || Number(session.state?.turnCount ?? 0) > 0) return session;
  const scenePersona = await getScenePersona(session.userId, session.worldId);
  if (!scenePersona || session.sessionPersona?.persona?.id === scenePersona.id || !await canSelectSessionPersona(session)) return session;
  const result = await setSessionPersonaSelection(session.userId, session.id, { kind: "player", id: scenePersona.id }, session.sessionPersona?.selectionVersion ?? "");
  if (!result.data && result.error !== "Persona selection changed" && result.error !== "Persona can only be selected during the greeting") return session;
  const [current] = await db.select(sessionColumns).from(playSessions)
    .where(and(eq(playSessions.id, session.id), eq(playSessions.userId, session.userId)));
  return current ? { ...session, ...current } : session;
}

/** Capture identity before generation. Rewinding history never reopens selection. */
export async function freezeSessionPersona(userId: string, sessionId: string) {
  return db.transaction(async tx => {
    const [owned] = await tx.select(sessionColumns).from(playSessions).where(and(eq(playSessions.id, sessionId), eq(playSessions.userId, userId))).for("update");
    if (!owned || owned.sessionPersona?.started && owned.sessionPersona.persona) return owned ?? null;
    let persona = owned.sessionPersona?.persona ?? legacySessionPersona(owned.state).persona;
    // An old story's captured identity wins over subsequent account changes.
    const greeting = await canSelectSessionPersona(owned, tx);
    if (greeting && !persona) {
      persona = (await resolvePersonaSelection(userId, { kind: "account" }, undefined, tx)).data ?? null;
    } else if (greeting && persona?.id && owned.sessionPersona?.selection?.kind !== "preset") {
      const [current] = await tx.select().from(userPersonas).where(and(eq(userPersonas.id, persona.id), eq(userPersonas.userId, userId)));
      persona = current ?? persona;
    }
    const sessionPersona: SessionPersona = { ...owned.sessionPersona, ...captureSessionPersona(persona ?? { name: "Player" }), selection: personaSelectionSchema.safeParse(owned.sessionPersona?.selection).data ?? { kind: "account" }, started: true, selectionVersion: crypto.randomUUID() };
    await tx.update(playSessions).set({ personaLocked: true, sessionPersona }).where(eq(playSessions.id, sessionId));
    return { ...owned, personaLocked: true, sessionPersona };
  });
}
