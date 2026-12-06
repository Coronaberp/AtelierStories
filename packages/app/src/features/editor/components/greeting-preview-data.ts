import {
  activeChapter, expandMacros, GameStateManager, isVariableActive, resolveStoryProgress,
  stripAngleMarkup, stripAngleVariableDirectives, stripStateReceipts,
  type WorldDefinition, type WorldEntry,
} from "@yumina/engine";
import { absoluteImageUrl } from "@/lib/asset-url";
import type { PersonaProfile } from "@/lib/persona-profile";
import { resolveDisplayMacros } from "@/lib/resolve-display-macros";
import { pendingChoicesFromMessages } from "@/features/chat/pending-choices";
import { slimMessages } from "@/features/chat/slim-messages";

type StartingStats = Record<string, number | string | boolean>;
const previewTimestamp = new Date(0).toISOString();

export function projectGreetingPreview(
  world: WorldDefinition,
  greeting: WorldEntry,
  playerName: string,
  persona: PersonaProfile | null,
  startingStats?: StartingStats,
) {
  const manager = new GameStateManager(world);
  for (const [key, value] of Object.entries(greeting.initialVariables ?? {})) manager.set(key, value);
  const seed = manager.getSnapshot();
  seed.activeGreetingId = greeting.id;
  seed.activeChapterId = activeChapter(world, seed)?.id;

  if (startingStats) {
    for (const variable of world.variables) {
      const value = startingStats[variable.id];
      if (typeof value === variable.type && !variable.internal && variable.aiAccess !== "none" && isVariableActive(variable, seed)) {
        manager.set(variable.id, value);
      }
    }
  }
  const state = resolveStoryProgress(world, { ...seed, variables: manager.getSnapshot().variables }, { selectEnding: false });
  // Keep {{user}} in the authored swipe so speech attribution and choices can
  // use the same raw text as a real session. Expand it only for display.
  const stored = expandMacros(greeting.content, world, {
    ...state,
    metadata: {
      ...state.metadata,
      personaActive: !!persona,
      personaName: "{{user}}",
      personaAppearance: persona?.appearance,
      personaPersonality: persona?.personality,
      personaBackstory: persona?.backstory,
      personaEntries: persona?.entries,
    },
  });
  const activeEntries = world.entries.filter(entry => entry.enabled !== false);
  const charName = activeEntries.find(entry => entry.role === "character" && entry.enabled)?.name ?? "Assistant";
  const variableKeys = world.variables.flatMap(variable => [variable.id, variable.name]);
  const display = resolveDisplayMacros(stripAngleVariableDirectives(stored, variableKeys), playerName, charName);
  const messages = stored.trim() ? [{
    id: `greeting-preview-${greeting.id}`,
    sessionId: "",
    role: "assistant" as const,
    status: "complete" as const,
    content: display,
    createdAt: previewTimestamp,
    stateSnapshot: state,
    swipes: [{ content: stored, stateSnapshot: state, createdAt: previewTimestamp }],
    activeSwipeIndex: 0,
  }] : [];
  const variableIds = new Set(world.variables.map(variable => variable.id));
  const variableIdsByName = Object.fromEntries(world.variables.flatMap(variable => {
    const name = variable.name?.trim();
    return name && !variableIds.has(name) ? [[name, variable.id]] : [];
  }));

  return {
    state,
    messages: slimMessages(messages, world.variables),
    pendingChoices: pendingChoicesFromMessages(messages),
    greetingContent: stripAngleMarkup(stripStateReceipts(display)),
    variableIdsByName,
    entries: activeEntries.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map(entry => ({
      id: entry.id,
      name: entry.name,
      content: entry.content,
      keywords: entry.keywords ?? [],
      position: entry.position,
      section: entry.section,
      enabled: entry.enabled,
      role: entry.role ?? "lore",
      tags: entry.tags,
      conditions: entry.conditions ?? [],
      conditionLogic: entry.conditionLogic ?? "all",
      portrait: absoluteImageUrl(entry.portrait),
    })),
  };
}
