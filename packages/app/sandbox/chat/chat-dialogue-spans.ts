import { presentationLiteralRanges, presentationQuoteEnd } from "@yumina/engine";
import { dialogueSpans, type DialogueSpan } from "./dialogue-spans";

/** Chat retains Markdown rather than flattening spoken formatting. The VN's
 * shared lexer stays unchanged; recover its legacy escaped/bold quotations
 * only for Chat's attribution, without changing their original bytes. */
type ChatSpan = Omit<DialogueSpan, "kind"> & { kind: DialogueSpan["kind"] | "thought"; content?: string };

export function chatDialogueSpans(source: string): ChatSpan[] {
  const spans: ChatSpan[] = [];
  const closing: Record<string, string> = { '"': '"', "'": "'", "“": "”", "‘": "’", "«": "»", "「": "」", "『": "』" };
  const protectedRanges = presentationLiteralRanges(source).filter(range => source[range.start] !== "\\");
  for (const span of dialogueSpans(source)) {
    const bold = span.kind === "action" && /^(\*\*|__)([\s\S]*)\1$/.exec(span.text);
    const inner = bold ? bold[2]!.replace(/\\(["'“”‘’«»「」『』])/g, "$1") : "";
    if (bold && closing[inner[0]!] && inner.at(-1) === closing[inner[0]!] && presentationQuoteEnd(inner, 0) === inner.length) {
      spans.push({ ...span, kind: "dialogue" });
      continue;
    }
    if (span.kind === "literal") {
      const thought = /^(`{1,2})(?!`)([^\n]+?)\1$/.exec(span.text);
      if (thought) { spans.push({ ...span, kind: "thought", content: thought[2] }); continue; }
    }
    if (span.kind === "action") {
      const action = /^(\*{1,3}|_{1,3})([\s\S]+)\1$/.exec(span.text);
      if (action) {
        const delimiter = action[1]!;
        const body = action[2]!;
        const inner = chatDialogueSpans(body).map(part => {
          if (part.kind !== "dialogue") return part;
          const before = body.slice(0, part.end - part.text.length);
          const after = body.slice(part.end);
          // Quoted terms and silently mouthed words remain part of the action.
          if (/\b(?:scrawl|inscription|headline|sign)\s*:\s*[^.!?\n]{0,100}$/i.test(before)) return { ...part, kind: "text" as const };
          if (/\b(?:mouthed|described as|scrawl(?:ed)?|inscription|written|scribbled|reads?)\s*[:—-]?\s*$/i.test(before) || (/^\s+\p{Ll}/u.test(after) && /^.\w+.$/u.test(part.text))) return { ...part, kind: "text" as const };
          return part;
        });
        if (inner.some(part => part.kind === "dialogue" || part.kind === "thought")) {
          let end = span.end - span.text.length;
          inner.forEach((part, index) => {
            const text = (index === 0 ? delimiter : "") + part.text + (index === inner.length - 1 ? delimiter : "");
            end += text.length;
            const kind = part.kind === "text" ? "action" : part.kind;
            const content = kind === "action" ? part.text.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, left, body, right) => body ? left + delimiter + body + delimiter + right : part.text) : part.content ?? part.text;
            spans.push({ kind, text, content, end });
          });
          continue;
        }
      }
    }
    if (span.kind !== "text") { spans.push(span); continue; }
    const start = span.end - span.text.length;
    let offset = 0;
    for (const match of span.text.matchAll(/\\"[\s\S]*?\\"/g)) {
      const at = start + match.index!;
      if (protectedRanges.some(range => at >= range.start && at < range.end)) continue;
      if (match.index! > offset) spans.push({ kind: "text", text: span.text.slice(offset, match.index), end: at });
      offset = match.index! + match[0].length;
      spans.push({ kind: "dialogue", text: match[0], end: start + offset });
    }
    if (offset < span.text.length) spans.push({ kind: "text", text: span.text.slice(offset), end: span.end });
  }
  return spans;
}
