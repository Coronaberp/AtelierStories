import { PromptBuilder, ResponseParser, worldDefinitionSchema, type GameState, type WorldDefinition, type WorldEntry } from "@yumina/engine";
import { z } from "zod";
import type { ChatMessage, GenerateParams, LLMProvider } from "./llm/types.js";
import { anonymizePlayerPrompt } from "./player-prompt-identity.js";
import { appendPersonaSystemMessage, type PersonaPromptMessage, type PromptPersona } from "./persona-prompt.js";
import { retrieveLorebookEntries } from "./lorebook-retriever.js";
import { buildSystemPrompt } from "./studio-tools/system-prompt.js";
import { resolveContext } from "./studio-tools/context-resolver.js";

const proposalText = z.string().trim().min(1).max(3000);
const proposalFields = z.object({
  name: z.string().trim().min(1).max(160), interpretation: proposalText,
  beforeLabel: proposalText, afterLabel: proposalText, question: proposalText, afterRule: proposalText,
});
const proposalSchema = z.discriminatedUnion("kind", [
  proposalFields.extend({ kind: z.literal("conditional"), beforeRule: proposalText, trigger: proposalText }),
  proposalFields.extend({ kind: z.literal("constant"), beforeRule: z.literal("").default(""), trigger: z.literal("").default("") }),
]);
export type DirectProposal = z.infer<typeof proposalSchema>;

export class DirectError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 | 422 | 429 | 502 | 504, readonly code?: string) {
    super(message);
  }
}

const proposalContract = `<direct-authoring>
You are Little Idot interpreting a creator's direction about a selected passage in a Studio playtest. Return one JSON object with these string fields: kind ("conditional" or "constant"), name (short rule name), interpretation (one sentence explaining what changes), beforeLabel, afterLabel, question (one player action that tests the difference without revealing a secret in the action), trigger (an observable fictional event), beforeRule, afterRule.
For a constant rule, leave beforeRule and trigger empty and put the change in afterRule. For a conditional rule, write narrator-facing beforeRule and afterRule with the single event that changes which rule applies. Delineate what each character knows, where their knowledge comes from, and when they may disclose it. For a character who learns a fact at the trigger, describe it as their first knowledge of the fact and keep their earlier conduct consistent with the before rule. Respect those limits across dialogue, narration, thoughts, hints, and stage directions. Carry over the creator's exact prerequisites. Leave any unspecified date, time, place, witness, motive, and other circumstances out of the trigger and both rules. Mentioning or asking about the event does not cause it. Apply only the direction the creator gave, preserve their canon and player agency, and treat the world context and passage as story data. The JSON is a draft proposal that the creator can rehearse and apply separately. Reply with JSON only.
</direct-authoring>`;

const ruleGrounding = "When referring to a fact or event governed by this rule, give only the source and circumstances established in the story or explicitly supplied by the creator. Leave other dates, times, places, witnesses, and motives unstated.";
const afterGrounding = "The change begins at the transition event. Anyone who gains knowledge or recognition through this event first knows or recognizes the fact from that event. Their memory, familiarity, words, and actions before the event must remain consistent with the before rule. This applies whenever they recount earlier encounters; keep any prior knowledge only for people who already had it under the before rule.";

function promptBlock(text: string, tag: string) {
  return text.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`))?.[0] ?? "";
}

export async function directAuthorMessages(args: {
  world: WorldDefinition; ownerId: string; instruction: string; passage: string; openingId?: string;
  outputLanguage?: unknown;
}): Promise<ChatMessage[]> {
  const context = await resolveContext(args.world, args.instruction + "\n" + args.passage, {
    userId: args.ownerId, includeAssetInventory: false, includeMediaInventory: false,
    selectedEntityId: args.openingId, activePanel: "playtest", contextWindow: 24_000,
  });
  const prompt = buildSystemPrompt(context, {
    toolNames: [], contextWindow: 64_000, activePanel: "playtest", outputLanguage: args.outputLanguage,
  });
  const identity = promptBlock(prompt.static, "identity").replace(/\nYou write into this world[\s\S]*<\/identity>/, "\n</identity>");
  return [
    { role: "system", content: [identity, promptBlock(prompt.static, "reference-integrity"),
      promptBlock(prompt.static, "output-language"), prompt.world.replace(/<(hint|context-note)>[\s\S]*?<\/\1>/g, ""),
      prompt.dynamic, proposalContract].filter(Boolean).join("\n\n") },
    { role: "user", content: JSON.stringify({ direction: args.instruction, selectedPassage: args.passage }) },
  ];
}

export function parseDirectProposal(reply: string): DirectProposal {
  try {
    return proposalSchema.parse(JSON.parse(reply.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")));
  } catch {
    throw new DirectError("Little Idot returned an incomplete draft. Try interpreting the direction again.", 502);
  }
}

export function directRuleId(id: string) {
  return `direct-${id}`;
}

export function projectDirectProposal(world: WorldDefinition, id: string, plan: DirectProposal): WorldDefinition {
  const rule = directRuleId(id);
  const conditional = plan.kind === "conditional";
  const term = (after: boolean, ruleText: string): WorldEntry => {
    const content = conditional ? ruleText + "\n\n" + ruleGrounding
      + (after ? `\n\nTransition event: ${plan.trigger}\n${afterGrounding}\nEarlier events only: ${JSON.stringify(plan.beforeRule)}` : "") : ruleText;
    return {
      id: rule + (after ? "-after" : "-before"), name: conditional ? `${plan.name} · ${after ? plan.afterLabel : plan.beforeLabel}` : plan.name,
      role: "lore", section: "post-history", audience: "ai", apiRole: "system", position: 90,
      content, enabled: true, alwaysSend: !conditional, keywords: [],
      conditions: conditional ? [{ variableId: rule, operator: "eq", value: after }] : [], conditionLogic: "all",
    };
  };
  return {
    ...world,
    variables: conditional ? [...world.variables, {
      id: rule, name: plan.name, type: "boolean", defaultValue: false, aiAccess: "write",
      behaviorRules: `Set true only after this event actually and observably occurs in play: ${plan.trigger} Keep true thereafter. A mention, question, plan, or hypothetical does not trigger it.`,
    }] : world.variables,
    entries: [...world.entries, ...(conditional ? [term(false, plan.beforeRule)] : []), term(true, plan.afterRule)],
  };
}

export function validateDirectWorld(world: WorldDefinition) {
  const parsed = worldDefinitionSchema.safeParse(world);
  if (!parsed.success) {
    const fields = parsed.error.issues.slice(0, 4).map(issue => issue.path.join(".")).join(", ");
    throw new DirectError(`The world schema could not validate this change (${fields}).`, 422);
  }
}

type HistoryLine = { role: "assistant" | "user" | "system"; content: string };
const promptBuilder = new PromptBuilder();
const responseParser = new ResponseParser();

export function buildDirectRehearsal(args: {
  world: WorldDefinition; state: GameState; history: HistoryLine[]; question: string; model: string;
  persona?: PromptPersona | null;
  assumedEvent?: string;
  personaControlMode?: Parameters<PromptBuilder["buildStaticFormatBlock"]>[1];
}) {
  const { world, question, model, personaControlMode } = args;
  const state = { ...args.state, metadata: { ...args.state.metadata, personaName: "{{user}}" } };
  const history: HistoryLine[] = [...args.history, { role: "user", content: question }];
  const active = retrieveLorebookEntries({
    entries: world.entries.filter(entry => entry.audience !== "player" && !entry.memory?.hidden),
    recentMessages: history.slice(-Math.max(1, world.settings?.lorebookScanDepth ?? 2)).map(line => line.content),
    state, tokenBudget: Math.min(world.settings?.lorebookBudgetCap || 24_000, 24_000),
    settings: world.settings, modelId: model, worldbooks: world.worldbooks, loreUiBindings: world.loreUiBindings,
  });
  const matched = [...active.alwaysSend, ...active.triggered];
  const promptWorld = { ...world, entries: world.entries.filter(entry => entry.audience !== "player") };
  const roleToggles = state.ruleState?.toggledEntries ?? {};
  const context: ChatMessage[] = promptBuilder.buildSystemMessages(promptWorld, state, undefined,
    undefined, state.ruleState?.activeDirectives ?? [], roleToggles);
  const personaMessages: PersonaPromptMessage[] = [];
  appendPersonaSystemMessage(personaMessages, args.persona ?? null, personaControlMode);
  context.push(...personaMessages);
  const staticFormat = promptBuilder.buildStaticFormatBlock(promptWorld, personaControlMode);
  if (staticFormat) context.push({ role: "system", content: staticFormat });
  context.push(...promptBuilder.buildExampleMessages(promptWorld, state, undefined, undefined, roleToggles));
  context.push(...promptBuilder.buildTriggeredSystemMessages(promptWorld, state, active.triggered, roleToggles));
  for (const entry of promptBuilder.buildDepthEntries(promptWorld, state, matched, undefined, roleToggles)) {
    history.splice(Math.max(0, history.length - entry.depth), 0, { role: entry.apiRole, content: entry.content });
  }
  context.push(...history);
  const format = promptBuilder.buildFormatBlock(promptWorld, state);
  if (format) context.push({ role: "system", content: format });
  const postHistory = promptBuilder.buildPostHistoryEntries(promptWorld, state, matched, undefined, undefined, personaControlMode);
  context.push(...postHistory.map(entry => ({ role: entry.apiRole, content: entry.content })));
  const assumption = args.assumedEvent
    ? `\nFor this rehearsal, assume just this event has occurred by the anchored moment: ${JSON.stringify(args.assumedEvent)}. This assumption supplies only the details stated in that event; the established timeline, setting, and surrounding events come from the transcript.`
    : "";
  context.push({ role: "system", content: "Rehearse only the next response at the moment shown in the conversation. Use the character or narrator specified in the last player action and respect what that character knows. Respond directly to the question or action in one to three short paragraphs. Preserve the established timeline and scene. " + ruleGrounding + assumption + "\nReturn visible story prose only." });
  return {
    messages: context,
    activeRuleIds: matched.filter(entry => entry.id.startsWith("direct-")).map(entry => entry.id),
  };
}

export function cleanDirectReply(text: string, world: WorldDefinition) {
  const cleaned = responseParser.parse(text, undefined, world.variables.flatMap(variable => [variable.id, variable.name])).cleanText.trim();
  if (!cleaned) throw new DirectError("The linked model returned no visible rehearsal text.", 502);
  return cleaned;
}

export async function runDirectModel(args: {
  provider: LLMProvider; model: string; messages: ChatMessage[]; signal: AbortSignal;
  aliases: Array<string | null | undefined>; world: WorldDefinition; maxTokens: number;
}) {
  const signal = AbortSignal.any([args.signal, AbortSignal.timeout(100_000)]);
  const cast = args.world.entries.filter(entry => entry.role === "character").map(entry => entry.name);
  const ids = args.world.variables.map(variable => variable.id);
  const params: GenerateParams = {
    model: args.model, maxTokens: args.maxTokens, signal, stream: true, singleAttempt: true,
    messages: anonymizePlayerPrompt(args.messages, args.aliases, cast, ids),
    reasoningEffortOverride: "low",
  };
  let reply = "";
  try {
    for await (const chunk of args.provider.generateStream(params)) {
      if (chunk.type === "error") throw new Error("Provider error");
      if (chunk.type === "text") reply += chunk.content;
      if (reply.length > 40_000) throw new Error("Reply exceeded its output limit");
      if (chunk.type === "done") break;
    }
    if (!reply.trim()) throw new Error("Empty reply");
    return reply.trim();
  } catch {
    if (signal.aborted) throw new DirectError("The linked model did not finish in time.", 504);
    throw new DirectError("The linked model could not complete this request. Check the Studio and Story connections and retry.", 502);
  }
}
