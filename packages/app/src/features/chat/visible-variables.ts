import { isVariableActive, migrateWorldDefinition, type GameState, type WorldDefinition } from "@yumina/engine";

/** Read authoritative session state. The sandbox receives no definitions or rules. */
export function visibleSessionStats(session: {
  world?: { schema?: unknown };
  state?: GameState;
}) {
  if (!session.world?.schema || !session.state?.variables) return [];
  const world = migrateWorldDefinition(session.world.schema as WorldDefinition);
  return world.variables.flatMap(variable =>
    !variable.internal && isVariableActive(variable, session.state!) && Object.hasOwn(session.state!.variables, variable.id)
      ? [{ id: variable.id, name: variable.name || variable.id, min: variable.min, max: variable.max, value: session.state!.variables[variable.id] }] : []);
}

export function visibleSessionVariables(session: Parameters<typeof visibleSessionStats>[0]): Record<string, unknown> {
  return Object.fromEntries(visibleSessionStats(session).map(stat => [stat.id, stat.value]));
}
