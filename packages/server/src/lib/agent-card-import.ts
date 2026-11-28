import { z } from "zod";
import { convertTavernCard } from "../../../app/src/lib/convert-tavern-card.js";

// Validate every field the shared browser converter reads before invoking it.
// Unknown CCV2 extensions are accepted, but are not necessarily imported.
const loreEntry = z.object({
  keys: z.array(z.string()).optional(), secondary_keys: z.array(z.string()).optional(),
  comment: z.string().optional(), content: z.string().optional(),
  constant: z.boolean().optional(), selective: z.boolean().optional(), enabled: z.boolean().optional(),
  position: z.union([z.string(), z.number()]).optional(), insertion_order: z.number().optional(),
  use_regex: z.boolean().optional(),
  extensions: z.object({ position: z.number().optional(), depth: z.number().optional(), role: z.number().optional(), selectiveLogic: z.number().optional(), match_whole_words: z.boolean().nullable().optional(), prevent_recursion: z.boolean().optional(), exclude_recursion: z.boolean().optional() }).passthrough().optional(),
}).passthrough();
const cardSchema = z.object({
  spec: z.literal("chara_card_v2"),
  spec_version: z.string().optional(),
  data: z.object({
    name: z.string().trim().min(1), description: z.string().optional(), personality: z.string().optional(),
    scenario: z.string().optional(), first_mes: z.string().optional(), mes_example: z.string().optional(),
    system_prompt: z.string().optional(), post_history_instructions: z.string().optional(),
    creator_notes: z.string().optional(), creator: z.string().optional(), character_version: z.string().optional(),
    tags: z.array(z.string()).optional(), alternate_greetings: z.array(z.string()).optional(),
    extensions: z.object({ depth_prompt: z.object({ prompt: z.string().optional(), depth: z.number().optional(), role: z.string().optional() }).passthrough().optional() }).passthrough().optional(),
    character_book: z.object({ name: z.string().optional(), entries: z.array(loreEntry).optional() }).passthrough().optional(),
  }).passthrough(),
}).passthrough();

export function prepareAgentCardImport(input: unknown) {
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return { success: false as const, details: parsed.error.flatten() };
  const schema = convertTavernCard({ spec: parsed.data.spec, data: parsed.data.data });
  return { success: true as const, world: { name: schema.name, description: schema.description, schema } };
}
