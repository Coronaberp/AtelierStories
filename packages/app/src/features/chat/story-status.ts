import { characterIdentifiers, displayCharacterName, historicalCharacterEncounters, type Variable } from "@yumina/engine";
import { filterStatusByEncounter } from "../../../../../interfaces/vn/status-data";
import { initialStatusConfig, readStatusConfig } from "../editor/lib/status-visualizations";
import { visibleSessionVariables } from "./visible-variables";

type StatusEntry = { id: string; name: string; role: string; enabled?: boolean };
type StoryStatusSession = Parameters<typeof visibleSessionVariables>[0] & {
  world?: { schema?: { variables?: Variable[]; entries?: StatusEntry[]; rootComponent?: { files?: Record<string, string> } } };
  messages?: Array<{ id: string; role: string; status?: string; content?: string; rawContent?: string | null; activeSwipeIndex?: number | null; swipes?: Array<{ content?: string; rawContent?: string | null }> | null }>;
  messageTotal?: number;
};

export async function getStoryStatus(session: StoryStatusSession, readEarlier: (beforeId: string) => Promise<string[]>) {
  const values = visibleSessionVariables(session);
  const schema = session.world?.schema;
  const active = (schema?.variables ?? []).filter(variable => Object.hasOwn(values, variable.id));
  let config = initialStatusConfig(active);
  const source = schema?.rootComponent?.files?.["status-config.ts"];
  if (source) {
    try { config = readStatusConfig(source); }
    catch { /* The player still has access to the built-in display. */ }
  }
  const entries = (schema?.entries ?? []).filter(entry => entry.role === "character" && entry.enabled !== false);
  const aliases = characterIdentifiers(entries.map(entry => displayCharacterName(entry.name)));
  const characters = entries.map(entry => {
    const name = displayCharacterName(entry.name);
    return { id: entry.id, names: [name, ...aliases.filter(alias => alias.name === name).map(alias => alias.identifier)] };
  });
  const turns = (session.messages ?? []).filter(row => row.role === "assistant" && (row.status === "complete" || row.status === undefined));
  const met = new Set(turns.flatMap(row => {
    const swipe = row.swipes?.[row.activeSwipeIndex ?? 0];
    return historicalCharacterEncounters(entries, swipe?.rawContent || swipe?.content || row.rawContent || row.content || "");
  }));
  const fields = config.fields.filter(field => Object.hasOwn(values, field.variableId));
  config = { ...config, fields };
  let filtered = filterStatusByEncounter(config, characters, met);
  const oldestTurn = turns[0];
  if (filtered.fields.length < fields.length && oldestTurn && (session.messageTotal ?? 0) > (session.messages?.length ?? 0)) {
    try {
      for (const id of await readEarlier(oldestTurn.id)) met.add(id);
      filtered = filterStatusByEncounter(config, characters, met);
    } catch { /* If history is unavailable, only confirmed encounters unlock. */ }
  }
  filtered.groups = filtered.groups.filter(group => filtered.fields.some(field => field.group === group.id));
  const hidden = new Set(fields.filter(field => !filtered.fields.includes(field)).map(field => field.variableId));
  const allowed = new Set(filtered.fields.flatMap(field => [field.variableId,
    ...[field.maxVariableId, field.levelVariableId].filter(id => id && !hidden.has(id))]));
  return { config: filtered, values: Object.fromEntries(Object.entries(values).filter(([id]) => allowed.has(id))) };
}
