import { ModalHeader } from "../../components/ui/modal-surface";
import { useEffect, useMemo, useState } from "react";
import { GameStateManager, PromptBuilder, isVariableActive, type GameState, type WorldDefinition, type WorldEntry } from "@yumina/engine";
import type { Persona } from "@/stores/personas";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { readStatusConfig } from "../editor/lib/status-visualizations";

type TextFields = Pick<Persona, "appearance" | "personality" | "backstory">;
export type PersonaDraft = Pick<Persona, "name" | "entries" | "avatarUrl" | "sprites" | "note"> & TextFields & { startingStats?: Record<string, number | string | boolean> };
export type PersonaWorld = { name: string; description?: string; schema?: Record<string, unknown> };
type Props = {
  draft: PersonaDraft; world: PersonaWorld; state?: Record<string, unknown>;
  onCloseAutoFocus?: (event: Event) => void;
  onClose: () => void; onUse: (draft: PersonaDraft, adapted: boolean) => Promise<void>;
};

export function StoryPersonaReview({ draft, world, state, onClose, onUse, onCloseAutoFocus }: Props) {
  const [proposal, setProposal] = useState<(TextFields & { personaStats: ({ value: string | number | boolean; evidence: string | null } | null)[] }) | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const stats = useMemo(() => {
    if (!Array.isArray(world.schema?.variables) || !Array.isArray(world.schema?.entries)) return [];
    const definition = world.schema as unknown as WorldDefinition;
    const encounterVariables = new Set<string>();
    const statusSource = definition.rootComponent?.files?.["status-config.ts"];
    if (statusSource) {
      try {
        for (const field of readStatusConfig(statusSource).fields) {
          if (field.format !== "affinity" && !field.characterId && !field.characterIds?.length) continue;
          encounterVariables.add(field.variableId);
          if (field.levelVariableId) encounterVariables.add(field.levelVariableId);
        }
      } catch { /* Legacy cards may have an executable config. */ }
    }
    const manager = new GameStateManager(definition);
    const greeting = new PromptBuilder().buildGreetingEntries(definition)[0];
    if (!state) for (const [key, value] of Object.entries(greeting?.initialVariables ?? {})) manager.set(key, value);
    const snapshot = state ? state as unknown as GameState : manager.getSnapshot();
    if (!state && greeting) snapshot.activeGreetingId = greeting.id;
    return definition.variables.filter(v => !v.internal && v.aiAccess !== "none" &&
      !encounterVariables.has(v.id) && !/^rel(?:ationship)?s?[-_: ]/i.test(v.id) && isVariableActive(v, snapshot))
      .flatMap(v => {
        const value = snapshot.variables?.[v.id] ?? v.defaultValue;
        if (typeof value !== "number" && typeof value !== "boolean" && !(typeof value === "string" && value.length <= 100)) return [];
        return [{ id: v.id.slice(0, 300), name: (v.name || v.id).slice(0, 200), min: v.min, max: v.max, description: v.description?.slice(0, 300), value }];
      }).slice(0, 100);
  }, [state, world]);
  const visibleStats = stats.flatMap((stat, i) => {
    const estimate = proposal?.personaStats[i];
    return estimate ? [{ stat, estimate }] : [];
  });
  const scenario = ((world.schema?.entries ?? []) as WorldEntry[]).filter(e => e.enabled !== false && e.role === "scenario")
    .map(e => e.content).join("\n").slice(0, 4000);
  const request = JSON.stringify({ story: { title: world.name.slice(0, 500), description: (world.description ?? "").slice(0, 4000), scenario, stats },
    persona: { name: draft.name, appearance: draft.appearance, personality: draft.personality, backstory: draft.backstory, entries: draft.entries ?? [] } });
  useEffect(() => {
    const abort = new AbortController();
    setProposal(null); setError("");
    void (async () => {
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/personas/story-preview`, {
            method: "POST", credentials: "include", signal: abort.signal,
            headers: { "Content-Type": "application/json", Accept: "application/json" }, body: request,
          });
          if (!res.headers.get("content-type")?.includes("application/json")) {
            if (!attempt && [502, 503, 504, 520, 522, 524].includes(res.status)) {
              await new Promise(resolve => setTimeout(resolve, 1200));
              abort.signal.throwIfAborted();
              continue;
            }
            throw new Error(res.status === 403 ? "The site blocked the preview request. Refresh the page and retry."
              : "The preview service could not be reached. Your persona is safe. Please retry.");
          }
          const json = await res.json().catch(() => null);
          if (!res.ok || !json?.data) throw new Error(json?.error || "The preview was interrupted. Please retry.");
          if (!abort.signal.aborted) setProposal(json.data);
          break;
        }
      } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Conversion failed."); }
    })();
    return () => abort.abort();
  }, [request, attempt]);
  async function choose(adapted: boolean) {
    setSaving(true);
    try { await onUse(adapted && proposal ? { ...draft, appearance: proposal.appearance, personality: proposal.personality, backstory: proposal.backstory, startingStats: Object.fromEntries(visibleStats.filter(({ estimate }) => estimate.evidence).map(({ stat, estimate }) => [stat.id, estimate.value])) } : draft, adapted); }
    catch { setError("Could not save your choice. Please try again."); }
    finally { setSaving(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})} data-vn-dialog-surface="structured" className="z-[140] flex max-h-[86dvh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
      <ModalHeader asChild><header data-vn-dialog-header="" className="border-b border-border p-5 pr-12">
        <DialogTitle>{draft.name} in {world.name}</DialogTitle>
        <p className="mt-1 text-sm text-muted-foreground">Choose the version you want to play.</p>
      </header></ModalHeader>
      <div data-vn-dialog-body="" className="min-h-0 space-y-5 overflow-y-auto p-5">
        {!proposal && !error && <p role="status">Preparing your story version…</p>}
        {error && <p role="alert">{error} {!proposal && <button disabled={saving} className="underline" onClick={() => setAttempt(a => a + 1)}>Retry</button>}</p>}
        {proposal && (["backstory", "personality", "appearance"] as const).map(field =>
          <section key={field}><h3 className="mb-2 font-semibold capitalize">{field}</h3>
            <div className="grid gap-2 sm:grid-cols-2">{[["Original", draft[field]], ["Story version", proposal[field]]].map(([label, text]) =>
              <div className="rounded-xl border border-border p-3" key={label}><p className="mb-1 text-xs text-muted-foreground">{label}</p><p className="whitespace-pre-wrap break-words text-sm">{text || "Unspecified"}</p></div>)}</div>
          </section>)}
        <section><h3 className="font-semibold">{state ? "Current story stats" : "Story starting stats"}</h3>
          <p className="my-1 text-xs text-muted-foreground">{visibleStats.length || !proposal ? "Use story version to start with the values under Your persona." : "No public starting stats to display."}</p>
          {visibleStats.length > 0 && <table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th>Stat</th><th>Your persona</th><th>Story baseline</th></tr></thead>
            <tbody>{visibleStats.map(({ stat, estimate }) => <tr key={stat.id} className="border-t border-border align-top"><th className="py-1 pr-2 font-normal">{stat.name}</th>
              <td className="break-words py-1 pr-2">{String(estimate.value)}
                {estimate.evidence && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">From profile</summary>{estimate.evidence}</details>}</td><td>{String(stat.value)}</td></tr>)}</tbody></table>}
        </section>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-4">
        <Button variant="outline" disabled={saving} onClick={() => void choose(false)}>Use original</Button>
        <Button disabled={saving || !proposal} onClick={() => void choose(true)}>Use story version</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
