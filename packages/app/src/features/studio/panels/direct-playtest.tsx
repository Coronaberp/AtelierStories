import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { create } from "zustand";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { extractResponseChoices } from "@yumina/engine";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useChatStore, type Message } from "@/stores/chat";
import { useEditorStore } from "@/stores/editor";
import { resolveDisplayMacros } from "@/lib/resolve-display-macros";
import { readPlayerPresentation } from "@/lib/persona-profile";
import { cn } from "@/lib/utils";
import { markedSpeakerPassages } from "../../../../sandbox/chat/speaker-markers";

export type DirectPlaytestPassage = { turnId: string; passage: string; label: string };
type Passage = DirectPlaytestPassage;
export type DirectPlaytestAnchor = Passage & { worldId: string; sessionId: string };
export type ChooseDirectPassage = (current: Passage, onChoose: (passage: Passage) => void) => void;
type DockRequest = { anchor: DirectPlaytestAnchor; returnToPlaytest: () => void; choosePassage?: ChooseDirectPassage };
type Draft = { id: string; interpretation: string; beforeLabel: string; afterLabel: string; question: string };
type Reply = { label: string; text: string };
type Comparison = { before: Reply; after: Reply; canSave: boolean };
type Saved = {
  saved: { id: string; enabled?: boolean };
  world?: { id: string; schema: Record<string, unknown> };
};

const apiBase = import.meta.env.VITE_API_URL || "";
const fieldClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";

export const usePlaytestDirect = create<{ request: DockRequest | null }>(() => ({ request: null }));

function assistantMessages(messages: Message[]) {
  return messages.filter(message => message.role === "assistant" && message.content.trim()
    && message.status !== "streaming" && message.status !== "failed" && !message.id.startsWith("__"));
}

export function canDirectPlaytest(messages: Message[]) {
  return !!getDefaultDirectPassage(messages);
}

function passagesFor(message: Message) {
  return message.content.split(/\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*/).flatMap(text => {
    const visible = extractResponseChoices(text).text.trim();
    return visible ? [(text.includes(visible) ? visible : text.trim()).slice(0, 20_000)] : [];
  });
}

function labelledTurns(messages: Message[]) {
  return assistantMessages(messages).map((message, index) => ({
    message,
    label: message.id === messages[0]?.id ? "Opening scene" : `Narrator reply ${index + (messages[0]?.role === "assistant" ? 0 : 1)}`,
  }));
}

export function getDefaultDirectPassage(messages: Message[], turnId?: string, visibleText?: string): Passage | undefined {
  const turns = labelledTurns(messages);
  const candidates = turnId ? turns.filter(turn => turn.message.id === turnId) : turns.reverse();
  const rendered = visibleText?.trim();
  const plain = (text: string) => text.replace(/[*_`“”"’‘']/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  for (const { message, label } of candidates) {
    const paragraphs = passagesFor(message);
    if (!paragraphs.length) continue;
    const exact = rendered && rendered.length <= 20_000 && paragraphs.some(text => text.includes(rendered));
    const visible = rendered && plain(rendered);
    const matching = visible && paragraphs.find(text => plain(text).includes(visible));
    return { turnId: message.id, passage: (exact && rendered) || matching || paragraphs[0]!, label };
  }
}

function PassageText({ text }: { text: string }) {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/).map((part, index) => {
    if (index % 2 === 0) return part;
    return part.startsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : <em key={index}>{part.slice(1, -1)}</em>;
  });
}

async function directRequest<T>(method: string, args: object): Promise<T> {
  const response = await fetch(`${apiBase}/api/studio/direct/${method}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(typeof result?.error === "string" ? result.error : `Little Idot’s request failed (HTTP ${response.status}). Try again.`);
  }
  return result.data ?? result;
}

async function syncSavedWorld(result: Saved, anchor: DirectPlaytestAnchor) {
  if (useEditorStore.getState().serverWorldId === anchor.worldId) {
    await useEditorStore.getState().refreshWorldSchema();
  }
  const chat = useChatStore.getState();
  const session = chat.session;
  const world = result.world;
  if (world?.id === anchor.worldId && world.schema && session?.id === anchor.sessionId && session.world) {
    const mountedRoot = session.world.schema.rootComponent;
    // Direct only saves authored rules or scenes. Keep the live interface's
    // source identity so its compiled renderer and reading position survive.
    const schema = mountedRoot ? { ...world.schema, rootComponent: mountedRoot } : world.schema;
    chat.setSession({ ...session, world: { ...session.world, schema } });
  }
}

export function PlaytestPassagePicker({ messages, turnId, initialPassage, onClose, onChoose }: {
  messages: Message[];
  turnId: string | null;
  initialPassage?: string;
  onClose: () => void;
  onChoose: (passage: Passage) => void;
}) {
  const turns = labelledTurns(messages);
  const [selectedTurnId, setSelectedTurnId] = useState(turnId);
  const turn = turns.find(item => item.message.id === selectedTurnId) ?? turns.at(-1);
  const passages = turn ? passagesFor(turn.message) : [];
  const [selectedPassage, setSelectedPassage] = useState(() => Math.max(0, passages.findIndex(text => initialPassage && text.includes(initialPassage))));
  const passage = passages[selectedPassage];
  const sceneId = useId();
  const handedOff = useRef(false);
  const opener = useRef(document.activeElement);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent mobileSheet className="sm:max-w-xl" onEscapeKeyDown={event => event.stopPropagation()} onCloseAutoFocus={event => {
        if (handedOff.current) {
          event.preventDefault();
        } else if (opener.current instanceof HTMLElement && opener.current.isConnected) {
          event.preventDefault();
          opener.current.focus({ preventScroll: true });
        }
      }}>
        <DialogHeader>
          <DialogTitle>Choose a passage</DialogTitle>
          <DialogDescription>Choose the story moment this rule should address.</DialogDescription>
        </DialogHeader>
        {turn ? (
          <div className="grid min-w-0 gap-3">
            <label className="grid gap-1 text-sm" htmlFor={sceneId}>
              Scene or reply
              <select id={sceneId} className={fieldClass} value={turn.message.id} onChange={event => {
                setSelectedTurnId(event.target.value);
                setSelectedPassage(0);
              }}>
                {turns.map(item => <option key={item.message.id} value={item.message.id}>{item.label}</option>)}
              </select>
            </label>
            <div role="group" aria-label="Passages" className="grid max-h-[40dvh] gap-2 overflow-y-auto overscroll-contain p-1">
              {passages.map((text, index) => (
                <button
                  type="button" key={index} aria-pressed={selectedPassage === index}
                  className={cn("rounded-lg border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring",
                    selectedPassage === index ? "border-primary bg-primary/10" : "border-border hover:bg-accent")}
                  onClick={() => setSelectedPassage(index)}
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                    {selectedPassage === index && <Check aria-hidden="true" className="size-3" />}Passage {index + 1}
                  </span>
                  <span className="mt-1 block whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"><PassageText text={text} /></span>
                </button>
              ))}
            </div>
            <Button className="justify-self-end" type="button" disabled={!passage} onClick={() => {
              if (!passage) return;
              handedOff.current = true;
              onChoose({ turnId: turn.message.id, passage, label: turn.label });
            }}>
              Use this passage
            </Button>
          </div>
        ) : <p className="text-sm text-muted-foreground">Play an opening or wait for a narrator reply to finish.</p>}
      </DialogContent>
    </Dialog>
  );
}

type AuthorProps = { anchor: DirectPlaytestAnchor; onReturn: () => void; choosePassage?: ChooseDirectPassage };

export function PlaytestDirectDialog({ anchor, onReturn, choosePassage }: AuthorProps) {
  return (
    <Dialog open onOpenChange={open => { if (!open) onReturn(); }}>
      <DialogContent mobileSheet className="max-h-[85dvh] p-0 sm:max-w-lg" showClose={false} onEscapeKeyDown={event => event.stopPropagation()}>
        <DialogTitle className="sr-only">Little Idot</DialogTitle>
        <DialogDescription className="sr-only">Direction from the current playtest.</DialogDescription>
        <PlaytestDirectAuthor anchor={anchor} onReturn={onReturn} choosePassage={choosePassage} />
      </DialogContent>
    </Dialog>
  );
}

export function PlaytestDirectAuthor({ anchor: initialAnchor, onReturn, choosePassage }: AuthorProps) {
  const [anchor, setAnchor] = useState(initialAnchor);
  const [instruction, setInstruction] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [question, setQuestion] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [kind, setKind] = useState<"opening" | "ending">("opening");
  const [name, setName] = useState("");
  const [variableId, setVariableId] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<"interpret" | "compare" | "save" | "capture" | null>(null);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const instructionField = useRef<HTMLTextAreaElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const variables = useEditorStore(state => state.worldDraft.variables);
  const entries = useEditorStore(state => state.worldDraft.entries);
  const playerFallback = useEditorStore(state => state.worldDraft.settings.playerName || "Player");
  const playerName = useChatStore(state => readPlayerPresentation(state.session, playerFallback).name);
  const cast = entries.filter(entry => entry.role === "character" && entry.enabled).map(entry => entry.name);
  const id = useId();
  const context = { worldId: anchor.worldId, sessionId: anchor.sessionId, turnId: anchor.turnId, passage: anchor.passage };
  const busyText = busy === "interpret" ? "Drafting your rule…"
    : busy === "compare" ? "Testing a player move…" : "Saving to this card…";
  useEffect(() => {
    scrollArea.current?.scrollTo({ top: 0 });
  }, [draft?.id, Boolean(comparison), savedMessage]);

  useEffect(() => {
    const focusDirection = () => {
      const field = instructionField.current;
      if (field?.getClientRects().length && !window.matchMedia("(pointer: coarse)").matches) {
        field.focus({ preventScroll: true });
      }
    };
    const frame = requestAnimationFrame(focusDirection);
    window.addEventListener("studio:open-composer", focusDirection);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("studio:open-composer", focusDirection);
    };
  }, []);

  async function run(action: NonNullable<typeof busy>, task: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      await task();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function interpret(event: FormEvent) {
    event.preventDefault();
    const direction = instruction.trim();
    if (!direction) return;
    void run("interpret", async () => {
      const response = await directRequest<{ draft: Draft }>("interpret", { ...context, instruction: direction });
      setDraft(response.draft);
      setQuestion(response.draft.question);
      setComparison(null);
      setBusy("compare");
      const result = await directRequest<Comparison>("compare", { draftId: response.draft.id, question: response.draft.question });
      setComparison(result);
    });
  }

  function compare(event: FormEvent) {
    event.preventDefault();
    const move = question.trim();
    if (!draft || !move) return;
    void run("compare", async () => {
      const result = await directRequest<Comparison>("compare", { draftId: draft.id, question: move });
      setComparison(result);
    });
  }

  function save() {
    if (!draft || !comparison?.canSave) return;
    void run("save", async () => {
      const result = await directRequest<Saved>("save", { draftId: draft.id });
      await syncSavedWorld(result, anchor);
      setSavedMessage("Story rule saved to this card.");
    });
  }

  function capture(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || (kind === "ending" && variableId && !value)) return;
    const condition = kind === "ending" && variableId ? { variableId, value: value === "true" } : undefined;
    void run("capture", async () => {
      const result = await directRequest<Saved>("capture", { ...context, kind, name: name.trim(), condition });
      await syncSavedWorld(result, anchor);
      setSavedMessage(kind === "opening" ? "Opening saved to this card." : result.saved.enabled ? "Ending saved to this card." : "Disabled ending draft saved.");
    });
  }

  function changePassage() {
    choosePassage?.(anchor, next => {
      if (next.turnId === anchor.turnId && next.passage === anchor.passage) return;
      setAnchor({ ...anchor, ...next });
      setDraft(null);
      setQuestion("");
      setComparison(null);
      setError("");
    });
  }

  function replyText(text: string) {
    const resolved = resolveDisplayMacros(text, playerName, cast[0] || "Assistant");
    return markedSpeakerPassages(resolved, cast, resolved, false)?.map(part => part.text.trim()).filter(Boolean) ?? [resolved];
  }
  const sourceText = replyText(anchor.passage).join("\n\n");
  return (
    <section className="flex h-full max-h-full min-h-0 min-w-0 flex-col bg-background" aria-label="Story rule with Little Idot">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
        <img src="/little-idot.png" alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">Little Idot</h2>
          <p className="text-xs text-muted-foreground">Playtest · Story rule</p>
        </div>
        <Button variant="ghost" size="icon" type="button" aria-label="Return to playtest" onClick={onReturn} disabled={Boolean(busy)}><X /></Button>
      </header>
      <div ref={scrollArea} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {savedMessage ? (
          <div className="grid gap-3">
            <p role="status" className="font-medium text-primary">{savedMessage}</p>
            {draft && <p className="text-sm text-foreground">{draft.interpretation}</p>}
            <Button type="button" onClick={onReturn} className="justify-self-start">Return to playtest</Button>
          </div>
        ) : (
          <>
            <div className="border-l-2 border-primary/70 pl-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">{anchor.label}</span>
                {choosePassage && <button className="min-h-8 text-xs text-primary underline-offset-4 hover:underline" type="button" disabled={Boolean(busy)} onClick={changePassage}>Change passage</button>}
              </div>
              <p className="max-h-20 overflow-y-auto whitespace-pre-wrap break-words text-sm italic text-muted-foreground"><PassageText text={sourceText} /></p>
            </div>
            {!draft ? <form className="grid gap-2" onSubmit={interpret}>
              <label className="text-base font-semibold" htmlFor={`${id}-instruction`}>What should the story do differently?</label>
              <textarea ref={instructionField} id={`${id}-instruction`} className={fieldClass} rows={3} maxLength={2500} required disabled={Boolean(busy)}
                placeholder="e.g. The guard only opens the gate after I show my pass."
                value={instruction} onChange={event => setInstruction(event.target.value)} />
              <p className="text-xs text-muted-foreground">Little Idot will test your rule in two sample replies.</p>
              <Button className="justify-self-end" size="sm" type="submit" disabled={Boolean(busy) || !instruction.trim()}>Preview rule</Button>
            </form> : <>
              <section aria-label="Proposed rule" className="grid gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">Proposed rule</h3>
                  <button className="inline-flex min-h-8 items-center gap-1 text-xs text-primary" disabled={Boolean(busy)} onClick={() => {
                    setDraft(null); setComparison(null); setQuestion(""); setError("");
                    requestAnimationFrame(() => instructionField.current?.focus());
                  }}><Pencil size={13} /> Edit rule</button>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{draft.interpretation}</p>
              </section>
              <form onSubmit={compare} className="grid gap-2">
                <label htmlFor={`${id}-question`} className="text-sm font-semibold">Test player move</label>
                <textarea id={`${id}-question`} className={fieldClass} rows={2} required maxLength={3000} disabled={Boolean(busy)}
                  value={question} onChange={event => { setQuestion(event.target.value); setComparison(null); }} />
                {!comparison && !busy && <Button type="submit" size="sm" variant="outline" className="justify-self-start" disabled={!question.trim()}>Test this move</Button>}
              </form>
              {comparison && <section aria-label="Sample replies" className="grid gap-3">
                <h3 className="text-sm font-semibold">Sample replies</h3>
                {[comparison.before, comparison.after].map((reply, index) => <div key={index} className="border-l-2 border-border pl-3">
                  <h4 className="mb-1 text-xs font-semibold text-primary">{reply.label || (index ? draft.afterLabel : draft.beforeLabel)}</h4>
                  <div className="space-y-2 whitespace-pre-wrap break-words text-sm">{replyText(reply.text).map((part, i) => <p key={i}><PassageText text={part} /></p>)}</div>
                </div>)}
              </section>}
            </>}
            {!draft && <details className="border-t border-border pt-3">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Use passage as an opening or ending</summary>
              <form className="mt-2 grid gap-2" onSubmit={capture}>
                <label htmlFor={`${id}-kind`} className="text-sm">Scene type</label>
                <select id={`${id}-kind`} className={fieldClass} disabled={Boolean(busy)} value={kind}
                  onChange={event => setKind(event.target.value === "ending" ? "ending" : "opening")}>
                  <option value="opening">Opening</option><option value="ending">Ending</option>
                </select>
                <label htmlFor={`${id}-name`} className="text-sm">Scene name</label>
                <input id={`${id}-name`} className={fieldClass} value={name} maxLength={160} disabled={Boolean(busy)} required onChange={event => setName(event.target.value)} />
                {kind === "ending" && <>
                  <label htmlFor={`${id}-trigger`} className="text-sm">Trigger</label>
                  <select id={`${id}-trigger`} className={fieldClass} disabled={Boolean(busy)} value={variableId}
                    onChange={event => { setVariableId(event.target.value); setValue(""); }}>
                    <option value="">Disabled draft</option>
                    {variables.filter(variable => variable.type === "boolean").map(variable => <option key={variable.id} value={variable.id}>{variable.name}</option>)}
                  </select>
                  {variableId && <>
                    <label htmlFor={`${id}-value`} className="text-sm">Variable is</label>
                    <select id={`${id}-value`} className={fieldClass} disabled={Boolean(busy)} required value={value} onChange={event => setValue(event.target.value)}>
                      <option value="" disabled>Choose true or false</option><option value="true">True</option><option value="false">False</option>
                    </select>
                  </>}
                </>}
                <Button className="justify-self-start" size="sm" variant="outline" type="submit" disabled={Boolean(busy)}>Save {kind}</Button>
              </form>
            </details>}
          </>
        )}
        {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />{busyText}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      {!savedMessage && comparison?.canSave && <footer className="flex shrink-0 justify-end border-t border-border p-3">
        <Button type="button" disabled={Boolean(busy)} onClick={save}>
          <Check aria-hidden="true" /> Save rule to card
        </Button>
      </footer>}
    </section>
  );
}
