import { canonicalCharacterName, characterIdentifiers, displayCharacterName } from "../prompts/speaker-tag.js";

type CharacterEntry = { id: string; name: string; role?: string; enabled?: boolean };
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Only actual speaker or stage-presence markers and line-start dialogue count. */
export function historicalCharacterEncounters(entries: CharacterEntry[], text: string): string[] {
  const characters = entries.filter(entry => entry.role === "character" && entry.enabled !== false);
  const names = characters.map(entry => displayCharacterName(entry.name));
  const content = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`/g, "");
  const found = new Set<string>();
  function add(name: string | null) {
    const entry = characters.find(entry => displayCharacterName(entry.name) === name);
    if (entry) found.add(entry.id);
  }
  for (const match of content.matchAll(/(?:^|\n)[ \t]*\[\s*(?:speaker|name)\s*:\s*([^:\]\n]+)(?::[^\]\n]*)?\]/gi)) {
    add(canonicalCharacterName(names, displayCharacterName(match[1]!)));
  }
  for (const identity of characterIdentifiers(names)) {
    const dialogue = new RegExp(`(?:^|\\n)[ \\t]*(?:\\*\\*)?${escaped(identity.identifier)}(?:\\*\\*)?[ \\t]*[:：][ \\t]*\\S`, "iu");
    if (dialogue.test(content)) add(identity.name);
  }
  return [...found];
}
