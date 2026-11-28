import { and, eq } from "drizzle-orm";
import { GameStateManager, isVariableActive, type GameState, type WorldDefinition } from "@yumina/engine";
import { db } from "../db/index.js";
import { userWorldPersonas } from "../db/schema.js";

export async function readStartingStats(userId: string, worldId: string, personaId?: string, executor: Pick<typeof db, "select"> = db) {
  if (!personaId) return {};
  const [link] = await executor.select({ stats: userWorldPersonas.startingStats }).from(userWorldPersonas)
    .where(and(eq(userWorldPersonas.userId, userId), eq(userWorldPersonas.worldId, worldId), eq(userWorldPersonas.personaId, personaId)));
  return link?.stats ?? {};
}

export function applyStartingStats(world: WorldDefinition, state: GameState, stats: Record<string, string | number | boolean>) {
  if (!Object.keys(stats).length) return state;
  const manager = new GameStateManager(world, state);
  for (const variable of world.variables) {
    const value = stats[variable.id];
    if (value !== undefined && typeof value === variable.type && !variable.internal && variable.aiAccess !== "none" && isVariableActive(variable, state)) manager.set(variable.id, value);
  }
  return { ...state, variables: manager.getSnapshot().variables };
}
