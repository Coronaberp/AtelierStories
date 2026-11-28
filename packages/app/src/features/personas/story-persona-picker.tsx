import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, UserRound } from "lucide-react";
import { personaPresetsSchema, type PersonaPreset } from "@yumina/engine";
import type { PersonaSelection } from "@yumina/shared";
import { usePersonasStore } from "@/stores/personas";
import { StoryPersonaReview, type PersonaWorld } from "./story-persona-review";
import type { Persona } from "@/stores/personas";
import { PersonaEditModal } from "./persona-edit-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { resolveImageUrl } from "@/lib/asset-url";

export function StoryPersonaPicker({ worldId, value, onChange, disabled }: { worldId: string; value?: PersonaSelection; onChange: (selection: PersonaSelection) => void; disabled?: boolean }) {
  const storedPersonas = usePersonasStore(s => s.personas);
  const personas = storedPersonas.filter(persona => !persona.sceneScoped);
  const fetchPersonas = usePersonasStore(s => s.fetchPersonas);
  const [scenePersona, setScenePersona] = useState<{ worldId: string; id: string; name: string | null } | null>(null);
  const [world, setWorld] = useState<PersonaWorld | null>(null);
  const [review, setReview] = useState<{ persona: Persona; choice: PersonaSelection } | null>(null);
  const [presets, setPresets] = useState<PersonaPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [bindingFailed, setBindingFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { void fetchPersonas(); }, [fetchPersonas]);
  useEffect(() => {
    const controller = new AbortController();
    const load = async (path: string) => {
      const response = await fetch(`${import.meta.env.VITE_API_URL || ""}${path}`, {
        credentials: "include", signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      return (await response.json()).data;
    };
    void Promise.allSettled([
      load(`/api/personas/story-version/${worldId}`).then(({ personaId, personaName }) => {
        if (controller.signal.aborted || !personaId) return;
        setScenePersona({ worldId, id: personaId, name: personaName ?? null });
      }),
      load(`/api/worlds/${worldId}`).then((data) => {
        const parsed = personaPresetsSchema.safeParse(data.schema?.personaPresets ?? []);
        if (!parsed.success) throw new Error();
        if (controller.signal.aborted) return;
        setPresets(parsed.data);
        setWorld(data);
      }),
    ]).then(([binding, card]) => {
      if (controller.signal.aborted) return;
      setBindingFailed(binding.status === "rejected");
      setFailed(card.status === "rejected");
      setLoading(false);
    });
    return () => controller.abort();
  }, [worldId]);
  const activeScenePersona = scenePersona?.worldId === worldId ? scenePersona : null;
  const sceneChoice = activeScenePersona ? { kind: "player" as const, id: activeScenePersona.id } : null;
  const selection = value ?? sceneChoice ?? { kind: "account" as const };
  const accountPersona = personas.find(persona => persona.isActive);
  const sceneProfile = storedPersonas.find(persona => persona.id === activeScenePersona?.id);
  const sceneName = sceneProfile?.name ?? activeScenePersona?.name ?? "Player";
  const selected = (choice: PersonaSelection) => selection.kind === choice.kind && (!("id" in choice) || "id" in selection && choice.id === selection.id);
  const usingScenePersona = sceneChoice !== null && selected(sceneChoice);
  const chosen = selection.kind === "preset" ? presets.find(p => p.id === selection.id) :
    selection.kind === "player" ? personas.find(p => p.id === selection.id) : accountPersona;
  const item = (choice: PersonaSelection, name: string, avatar?: string | null) => <DropdownMenuItem key={`${choice.kind}:${'id' in choice ? choice.id : ''}`} role="menuitemradio" aria-checked={selected(choice)} disabled={disabled} onSelect={() => {
    const player = choice.kind === "player" ? personas.find(p => p.id === choice.id && p.id !== sceneChoice?.id) : choice.kind === "account" ? accountPersona : null;
    if (player && world) setReview({ persona: player, choice }); else onChange(choice);
  }} className="gap-3 rounded-lg py-2">
    {avatar ? <img src={resolveImageUrl(avatar) ?? undefined} className="h-8 w-8 shrink-0 rounded-lg object-cover" alt="" /> : <UserRound className="h-5 w-5 shrink-0 text-primary/70" />}<span className="min-w-0 flex-1 truncate">{name}</span>{selected(choice) && <Check className="h-4 w-4" />}
  </DropdownMenuItem>;
  const matches = (name: string) => name.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim());
  return <>
    <DropdownMenu open={open} onOpenChange={next => { setOpen(next); setQuery(""); }}>
      <DropdownMenuTrigger asChild><button ref={triggerRef} type="button" disabled={disabled || loading || bindingFailed} className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-background/40 px-3 py-2 text-left text-sm text-foreground hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60">
        <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">Persona for new session</span>
          <span className="block truncate">{loading ? "Loading…" : bindingFailed ? "Could not load the scene persona." : usingScenePersona ? `${sceneName} · Scene default` : chosen?.name ?? "Player"}</span>
        </span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="z-[110] w-[min(24rem,calc(100vw-3rem))] rounded-xl p-2">
        <input aria-label="Search personas" placeholder="Search personas…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.stopPropagation()} className="mb-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <div className="max-h-64 overflow-y-auto">
          {sceneChoice && matches(sceneName) && item(sceneChoice, `${sceneName} · Scene default`, sceneProfile?.avatarUrl)}
          {matches(accountPersona?.name ?? "Player") && item({ kind: "account" }, `${accountPersona?.name ?? "Player"} · Account default`)}
          <p className="px-2 py-2 text-xs font-medium text-muted-foreground">My personas</p>
          {personas.filter(p => p.id !== sceneChoice?.id && matches(p.name)).map(p => item({ kind: 'player', id: p.id }, p.name, p.avatarUrl))}
          {!personas.length && <p className="px-2 pb-2 text-xs text-muted-foreground">Create your own persona below.</p>}
          <p className="px-2 py-2 text-xs font-medium text-muted-foreground">Creator personas</p>
          {presets.filter(p => matches(p.name)).map(p => item({ kind: 'preset', id: p.id }, p.name, p.avatarUrl))}
          {!presets.length && <p className="px-2 pb-2 text-xs text-muted-foreground">{loading ? 'Loading…' : failed ? 'Could not load creator personas. Reopen the story picker to retry.' : 'This card has no creator personas.'}</p>}
        </div>
        <DropdownMenuItem disabled={disabled} onSelect={() => setCreating(true)} className="mt-1 gap-2 border-t border-border py-3"><Plus className="h-4 w-4" />Create my persona</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {review && world && <StoryPersonaReview draft={review.persona} world={world} onClose={() => setReview(null)}
      onCloseAutoFocus={(event) => {
        if (!triggerRef.current) return;
        event.preventDefault();
        triggerRef.current.focus({ preventScroll: true });
      }}
      onUse={async (draft, adapted) => {
        if (adapted) {
          const persona = await usePersonasStore.getState().createPersona(draft, worldId);
          if (!persona) throw new Error("Save failed");
          setScenePersona({ worldId, id: persona.id, name: persona.name });
          onChange({ kind: "player", id: persona.id });
        } else {
          onChange(review.choice);
        }
        setReview(null);
      }} />}
    <PersonaEditModal storyWorldId={worldId} world={world} onSaved={(id, adapted) => {
      if (adapted) setScenePersona({ worldId, id, name: null });
      onChange({ kind: "player", id });
    }} isOpen={creating} onClose={() => setCreating(false)} />
  </>;
}
