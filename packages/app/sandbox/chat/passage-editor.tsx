import { useState } from "react";
import { isPresentationLiteral, presentationLiteralRanges } from "@yumina/engine";
import { displayPersonaText, updatePersonaDisplayText } from "../../src/lib/persona-profile";

import { modelNotes } from "./model-notes";

type Passage = { prefix: string; text: string; label: string; editable: boolean };

export function splitEditPassages(source: string, userMessage: boolean): Passage[] {
  const firstLabel = userMessage ? "Your message" : "Passage";
  const notes = modelNotes(source);
  if (userMessage && !notes.length) return [{ prefix: "", text: source, label: firstLabel, editable: true }];
  const literal = presentationLiteralRanges(source);
  const result: Passage[] = [];
  let cursor = 0, prefix = "", label = firstLabel;
  function append(end: number) {
    const raw = source.slice(cursor, end);
    const text = raw.trim();
    const leading = raw.length - raw.trimStart().length;
    result.push({ prefix: prefix + raw.slice(0, leading), text, label, editable: !!text });
    prefix = text ? raw.slice(leading + text.length) : "";
  }
  const markers = userMessage ? [] : [...source.matchAll(/\[\s*(speaker|name|scene)\s*:\s*([^\]\n]+)\]/gi)]
    .filter(marker => !isPresentationLiteral(literal, marker.index) && !notes.some(note => marker.index >= note.start && marker.index < note.end));
  const controls = [...markers.map(marker => ({ index: marker.index, marker })), ...notes.map(note => ({ index: note.start, note }))].sort((a, b) => a.index - b.index);
  for (const control of controls) {
    if ("note" in control) {
      const note = control.note;
      append(note.start);
      result.push({ prefix: prefix + note.opening, text: note.body, label: "Model note", editable: true });
      prefix = note.closing;
      cursor = note.end;
      continue;
    }
    const marker = control.marker;
    append(marker.index);
    prefix += marker[0];
    if (marker[1]!.toLowerCase() !== "scene") {
      const speaker = marker[2]!.split(":")[0]!.trim();
      label = /^narrator$/i.test(speaker) ? "Narration" : speaker || firstLabel;
    }
    cursor = marker.index + marker[0].length;
  }
  append(source.length);
  if (!result.some(part => part.editable)) result[result.length - 1]!.editable = true;
  if (prefix) result.push({ prefix, text: "", label, editable: false });
  return result;
}

export function PassageEditor({ source, userMessage, player, disabled, onChange }: {
  source: string; userMessage: boolean; player?: string; disabled?: boolean; onChange?: (source: string) => void;
}) {
  const [parts, setParts] = useState(() => splitEditPassages(source, userMessage));
  const first = parts.findIndex(part => part.editable);
  return <div className="classic-passage-editor">{parts.map((part, index) => part.editable && (
    <label key={index}>
      <span>{displayPersonaText(part.label, player)}</span>
      <textarea autoFocus={index === first} rows={1} disabled={disabled}
        value={displayPersonaText(part.text, player)}
        onChange={event => {
          const text = updatePersonaDisplayText(part.text, event.currentTarget.value, player);
          const next = parts.map((item, i) => i === index ? { ...item, text } : item);
          setParts(next);
          onChange?.(next.map(item => item.prefix + item.text).join(""));
        }} />
    </label>
  ))}</div>;
}
