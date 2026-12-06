import type { PlaytestVnPassage } from "../protocol";

export function visiblePlaytestVnPassage(
  host: ParentNode | null,
  messages: readonly Record<string, unknown>[],
): PlaytestVnPassage | null {
  const passage = host?.querySelector<HTMLElement>(".vn-dialogue[aria-label='Current passage']");
  if (!passage?.getClientRects().length || passage.closest("[inert], [hidden]")) return null;

  // The stock VN uses one-based assistant turn numbers, including the opening.
  const readingPosition = passage.querySelector(".vn-progress-summary > span")?.textContent ?? "";
  const turn = /^\s*Turn\s+(\d+)\s*\|/.exec(readingPosition);
  const visibleText = passage.querySelector(".vn-text")?.textContent?.trim();
  if (!turn || !visibleText) return null;

  const reply = messages.filter(message => message.role === "assistant")[Number(turn[1]) - 1];
  if (typeof reply?.id !== "string" || reply.id.startsWith("__") || reply.status === "failed" || reply.status === "streaming") return null;
  return { turnId: reply.id, visibleText: visibleText.slice(0, 16_000) };
}
