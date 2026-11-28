import { isPresentationLiteral, presentationLiteralRanges } from "@yumina/engine";

export function modelNotes(source: string, streaming = false) {
  const notes: { start: number; end: number; opening: string; body: string; closing: string }[] = [];
  if (!source.includes("((")) return notes;
  const literals = presentationLiteralRanges(source);
  const open = /\(\(note:[ \t]*/gi;
  for (let match; (match = open.exec(source));) {
    if (isPresentationLiteral(literals, match.index)) continue;
    const close = source.indexOf("))", open.lastIndex);
    if (close < 0 && !streaming) break;
    const end = close < 0 ? source.length : close + 2;
    notes.push({ start: match.index, end, opening: match[0], body: source.slice(open.lastIndex, close < 0 ? end : close), closing: close < 0 ? "" : "))" });
    open.lastIndex = end;
  }
  return notes;
}

export function withoutModelNotes(source: string, streaming = false) {
  let cursor = 0, visible = "";
  for (const note of modelNotes(source, streaming)) {
    visible += source.slice(cursor, note.start);
    cursor = note.end;
  }
  return visible + source.slice(cursor);
}
