import React from "react";
import type { StateValidationAudit } from "@yumina/shared";
import { ResponseParser, StructuredResponseParser, ThinkingTagFilter, stripAngleMarkup, stripStateReceipts, presentationLiteralRanges, isPresentationLiteral } from "@yumina/engine";
import { clampLanguage } from "../../../src/lib/language-clamp";

const copy = {
  en: ["Uncommitted reply", "This reply did not pass the state check. It was not added to the story and its updates were not applied. Read the draft below, then check the correction settings and retry."],
  zh: ["未应用的回复", "此回复未通过状态检查，未添加到剧情，也未应用其中的更新。可先阅读下方草稿，再检查修正设置并重试。"],
  "zh-Hant": ["未套用的回覆", "此回覆未通過狀態檢查，未加入劇情，也未套用其中的更新。可先閱讀下方草稿，再檢查修正設定並重試。"],
  ja: ["未適用の返信", "この返信は状態確認を通過しませんでした。物語に追加されず、更新も適用されていません。下書きを読んでから修正設定を確認し、再試行してください。"],
  es: ["Respuesta sin aplicar", "Esta respuesta no superó la comprobación de estado. No se añadió a la historia ni se aplicaron sus cambios. Lee el borrador, revisa la configuración de corrección y vuelve a intentarlo."],
} as const;

/** Display only. Never return effects, choices, HTML or accepted history. */
export function failedDraftText(audit: StateValidationAudit): string | null {
  if (audit.committed === true || !["failed", "cancelled", "stale"].includes(audit.outcome) || !audit.originalRaw?.trim()) return null;
  const raw = ThinkingTagFilter.strip(audit.originalRaw.slice(0, 65536));
  const structured = new StructuredResponseParser();
  const isStructured = structured.isStructuredResponse(raw);
  const parsed = isStructured ? structured.parse(raw) : new ResponseParser().parse(raw);
  if (isStructured && parsed.cleanText === raw) return null;
  const text = stripAngleMarkup(stripStateReceipts(parsed.cleanText));
  const literals = presentationLiteralRanges(text);
  return text.replace(/\[\s*(?:speaker|name|scene)\s*:[^\]\n]+\]/gi, (marker, offset: number) =>
    isPresentationLiteral(literals, offset) ? marker : "").trim() || null;
}

export function FailedDraftPreview({ audit, language }: { audit: StateValidationAudit; language?: string }): React.ReactElement | null {
  const text = failedDraftText(audit);
  if (!text) return null;
  const labels = copy[clampLanguage(language)];
  return <section aria-label={labels[0]} className="mb-4 min-w-0 space-y-2 rounded-lg border border-amber-300/30 bg-amber-300/5 p-3">
    <h3 className="font-medium text-amber-300">{labels[0]}</h3>
    <p className="text-sm text-white/70">{labels[1]}</p>
    <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-white/90">{text}</pre>
  </section>;
}
