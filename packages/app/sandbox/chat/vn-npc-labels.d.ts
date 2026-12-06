/** Classic supplies its own passage reader to the stock VN template. */
interface NpcLine {
  kind: string;
  name?: string;
  npcId?: string;
  npcGender?: string;
  text: string;
}

export function npcSpeakerLabels(
  api: { messages: readonly Record<string, unknown>[] },
  message: { id: string },
  lines: NpcLine[],
  readPassages: (api: unknown, prior: { content: string }) => NpcLine[],
): string[];
