import { StoryPersonaReview } from "@/features/personas/story-persona-review";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, Upload, UserRound } from "lucide-react";
import type { PersonaPreset } from "@yumina/engine";
import { personaSpriteExpressions, type PersonaSpriteExpression } from "@yumina/shared";
import { useEditorStore } from "@/stores/editor";
import { useAssetStore } from "@/stores/assets";
import { resolveImageUrl } from "@/lib/asset-url";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ImageImportDialog, type ImageImportContext } from "@/components/image-import-dialog";
import { useSession } from "@/lib/auth-client";

const EMPTY: PersonaPreset[] = [];
interface PersonaImageTarget {
  ownerId: string;
  worldId: string;
  draftId: string;
  personaId: string;
  expression?: PersonaSpriteExpression;
  original: string | null;
  controller: AbortController;
  uploading: boolean;
  accepted: boolean;
}

function targetIsCurrent(target: PersonaImageTarget, ownerId: string | undefined) {
  const state = useEditorStore.getState();
  if (ownerId !== target.ownerId || state.serverWorldId !== target.worldId || state.worldDraft.id !== target.draftId
    || state.readOnlyInspect || state.editingLocked || state.guestMode || state.loadingWorld || target.controller.signal.aborted) return false;
  const persona = state.worldDraft.personaPresets?.find(p => p.id === target.personaId);
  return !!persona && (target.expression ? persona.sprites?.[target.expression] ?? null : persona.avatarUrl ?? null) === target.original;
}

export function PersonasSection() {
  const world = useEditorStore(s => s.worldDraft);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const presets = useEditorStore(s => s.worldDraft.personaPresets) ?? EMPTY;
  const review = presets.find(p => p.id === reviewId);
  const variables = world.variables.filter(v => !v.internal && v.aiAccess !== "none" && ["string","number","boolean"].includes(v.type));
  const setField = useEditorStore(s => s.setField);
  const worldId = useEditorStore(s => s.serverWorldId);
  const locked = useEditorStore(s => s.readOnlyInspect || s.editingLocked || s.guestMode || s.loadingWorld);
  const { data: session, isPending } = useSession();
  const ownerId = session?.user.id;
  const currentOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  const active = useRef<PersonaImageTarget | null>(null);
  const [imageImport, setImageImport] = useState<PersonaImageTarget | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const disabled = locked || isPending || !ownerId;
  const change = (id: string, patch: Partial<PersonaPreset>) => setField("personaPresets", presets.map(p => p.id === id ? { ...p, ...patch } : p));

  useEffect(() => {
    const unsubscribe = useEditorStore.subscribe(() => {
      const target = active.current;
      if (target && !target.accepted && !targetIsCurrent(target, currentOwner.current)) {
        target.controller.abort(); active.current = null;
        setImageImport(null); setUploadingFor(null);
      }
    });
    return () => { unsubscribe(); active.current?.controller.abort(); active.current = null; };
  }, []);
  useEffect(() => {
    const target = active.current;
    if (target && (isPending || !targetIsCurrent(target, ownerId))) {
      target.controller.abort(); active.current = null;
      setImageImport(null); setUploadingFor(null);
    }
  }, [ownerId, isPending]);

  function closeImport() {
    active.current?.controller.abort(); active.current = null;
    setImageImport(null); setUploadingFor(null);
  }
  function openImport(personaId: string, expression?: PersonaSpriteExpression) {
    if (disabled || uploadingFor) return;
    const state = useEditorStore.getState();
    const persona = state.worldDraft.personaPresets?.find(p => p.id === personaId);
    if (!persona || !state.serverWorldId || !ownerId || state.readOnlyInspect || state.editingLocked || state.guestMode || state.loadingWorld) return;
    active.current?.controller.abort();
    const target: PersonaImageTarget = {
      ownerId, worldId: state.serverWorldId, draftId: state.worldDraft.id, personaId, expression,
      original: expression ? persona.sprites?.[expression] ?? null : persona.avatarUrl ?? null,
      controller: new AbortController(), uploading: false, accepted: false,
    };
    active.current = target; setImageImport(target);
  }
  async function uploadImage(image: File, target: PersonaImageTarget, context: ImageImportContext) {
    if (active.current !== target || target.uploading || target.accepted || !targetIsCurrent(target, currentOwner.current)) return;
    const abort = () => target.controller.abort();
    context.signal.addEventListener("abort", abort, { once: true });
    if (context.signal.aborted) abort();
    target.uploading = true;
    setUploadingFor(`${target.personaId}:${target.expression ?? "picture"}`);
    try {
      target.controller.signal.throwIfAborted();
      const asset = await useAssetStore.getState().uploadAsset(target.worldId, image, "image", {
        signal: target.controller.signal, onProgress: context.onProgress, silent: true,
      });
      if (active.current !== target || !targetIsCurrent(target, currentOwner.current)) return;
      if (!asset) throw new Error(target.expression ? "Could not upload this persona sprite. Please try again." : "Could not upload the persona picture. Please try again.");
      target.accepted = true;
      const state = useEditorStore.getState();
      state.setField("personaPresets", (state.worldDraft.personaPresets ?? []).map(p => {
        if (p.id !== target.personaId) return p;
        return target.expression ? { ...p, sprites: { ...p.sprites, [target.expression]: asset.url } } : { ...p, avatarUrl: asset.url };
      }));
    } finally {
      context.signal.removeEventListener("abort", abort);
      target.uploading = false;
      if (active.current === target) setUploadingFor(null);
    }
  }
  const removeSprite = (personaId: string, expression: PersonaSpriteExpression) => {
    const current = useEditorStore.getState();
    current.setField("personaPresets", (current.worldDraft.personaPresets ?? []).map(p => {
      if (p.id !== personaId || !p.sprites) return p;
      const sprites = { ...p.sprites };
      delete sprites[expression];
      return { ...p, sprites };
    }));
  };
  return <section className="space-y-5 p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="text-xl font-semibold text-foreground">Personas</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">Offer player characters for this card. Players can choose a creator persona or their own during the greeting.</p>
        <p className="mt-1 max-w-xl text-xs text-muted-foreground">Set starting stats directly or convert a persona’s profile into this story’s variables.</p></div>
      <Button disabled={presets.length >= 50} onClick={() => setField("personaPresets", [...presets, { id: crypto.randomUUID(), name: "New persona" }])}><Plus className="mr-2 h-4 w-4" />Add persona</Button>
    </div>
    {!presets.length && <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">No creator personas yet. Players can still use their own personas.</p>}
    {presets.map(p => <article key={p.id} className="space-y-4 rounded-xl border border-border bg-background/30 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        {p.avatarUrl ? <img src={resolveImageUrl(p.avatarUrl) ?? undefined} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : <UserRound className="h-10 w-10 shrink-0 text-primary/60" />}
        <label className="min-w-0 flex-1 text-xs text-muted-foreground">Name<Input aria-label="Persona name" maxLength={50} value={p.name} onChange={e => change(p.id, { name: e.target.value })} className="mt-1" /></label>
        <HoldToConfirm className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Remove ${p.name}`} onClick={() => setField("personaPresets", presets.filter(row => row.id !== p.id))}><Trash2 className="h-4 w-4" /></HoldToConfirm>
      </div>
      <fieldset disabled={locked} className="space-y-2">
        <legend className="text-sm font-semibold">Starting stats</legend>
        {Object.entries(p.startingStats ?? {}).map(([id, value]) => {
          const variable = variables.find(v => v.id === id);
          const update = (next: typeof value) => change(p.id, { startingStats: { ...p.startingStats, [id]: next } });
          return <div key={id} className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">{variable?.name || id}
              {typeof value === "boolean" ? <input type="checkbox" checked={value} onChange={e => update(e.target.checked)}/> :
                <Input className="w-32" type={typeof value === "number" ? "number" : "text"} maxLength={100} value={value}
                  onChange={e => update(typeof value === "number" ? Number(e.target.value) : e.target.value)} />}
            </label>
            <Button variant="ghost" onClick={() => { const next = { ...p.startingStats }; delete next[id]; change(p.id, { startingStats: next }); }}>Use story default</Button>
          </div>;
        })}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Add starting stat" value="" className="rounded-lg border border-border bg-card p-2 text-sm" onChange={e => {
            const v = variables.find(row => row.id === e.target.value);
            if (v) change(p.id, { startingStats: { ...p.startingStats, [v.id]: v.defaultValue as string | number | boolean } });
          }}><option value="">Add starting stat…</option>{variables.filter(v => !Object.hasOwn(p.startingStats ?? {}, v.id)).map(v => <option key={v.id} value={v.id}>{v.name || v.id}</option>)}</select>
          <Button variant="outline" onClick={() => setReviewId(p.id)}>Convert for this story</Button>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-xs text-muted-foreground">Picture URL<Input aria-label="Persona picture URL" value={p.avatarUrl ?? ""} maxLength={2048} onChange={e => change(p.id, { avatarUrl: e.target.value || null })} className="mt-1" /></label>
        <Button variant="outline" disabled={disabled || !worldId || uploadingFor !== null} onClick={() => openImport(p.id)}><Upload className="mr-2 h-4 w-4" />{uploadingFor === `${p.id}:picture` ? "Uploading…" : "Upload picture"}</Button>
      </div>
      {!worldId && <p className="text-xs text-muted-foreground">Save the card first to upload a picture.</p>}
      <section aria-label={`${p.name} VN stage sprites`} className="space-y-3 rounded-lg border border-border bg-card/40 p-3">
        <div><h3 className="text-sm font-semibold text-foreground">VN stage sprites</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Add transparent cutouts for the player's six expressions. These appear on stage when this persona speaks.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {personaSpriteExpressions.map(expression => {
            const ref = p.sprites?.[expression];
            const preview = resolveImageUrl(ref);
            const label = expression[0]!.toUpperCase() + expression.slice(1);
            const key = `${p.id}:${expression}`;
            return <article key={expression} className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="flex h-36 items-center justify-center bg-muted/40 p-2">{preview ? <img src={preview} alt={`${p.name} ${expression} sprite`} className="h-full max-w-full object-contain" /> : <UserRound className="h-8 w-8 text-muted-foreground/40" />}</div>
              <div className="space-y-2 border-t border-border p-2">
                <p className="text-center text-xs font-medium text-muted-foreground">{label}</p>
                <Button variant="outline" disabled={disabled || !worldId || uploadingFor !== null} aria-label={`Upload ${expression} sprite for ${p.name}`} onClick={() => openImport(p.id, expression)} className="h-9 w-full px-2 text-xs">
                  <Upload className="mr-1 h-3.5 w-3.5" />{uploadingFor === key ? "Uploading…" : preview ? "Replace" : "Upload"}
                </Button>
                {ref && <HoldToConfirm disabled={disabled || uploadingFor !== null} aria-label={`Remove ${expression} sprite for ${p.name}`} onClick={() => removeSprite(p.id, expression)} className={buttonVariants({ variant: "ghost", className: "h-8 w-full px-2 text-xs" })}>Remove</HoldToConfirm>}
              </div>
            </article>;
          })}
        </div>
        {!worldId && <p className="text-xs text-muted-foreground">Save the card first to upload sprites.</p>}
      </section>
      {([['appearance', 'Appearance', 2000], ['personality', 'Personality', 2000], ['backstory', 'Background', 5000]] as const).map(([key, label, max]) => <label key={key} className="block text-xs text-muted-foreground">{label}<textarea aria-label={`Persona ${label.toLowerCase()}`} value={p[key] ?? ""} maxLength={max} rows={3} onChange={e => change(p.id, { [key]: e.target.value })} className="mt-1 block w-full resize-y rounded-lg border border-border bg-background p-3 text-sm text-foreground outline-none focus:border-primary" /></label>)}
    </article>)}
    {review && <StoryPersonaReview world={{ name: world.name, description: world.description, schema: world as unknown as Record<string, unknown> }}
      draft={{ name: review.name, appearance: review.appearance ?? null, personality: review.personality ?? null, backstory: review.backstory ?? null,
        avatarUrl: review.avatarUrl ?? null, sprites: review.sprites, note: null }}
      onClose={() => setReviewId(null)} onUse={async (draft, adapted) => {
        if (adapted && !locked) change(review.id, { appearance: draft.appearance, personality: draft.personality, backstory: draft.backstory,
          startingStats: { ...review.startingStats, ...draft.startingStats } });
        setReviewId(null);
      }} />}
    {imageImport && <ImageImportDialog preserveOriginal maxBytes={Infinity} maxFiles={1} accept="image/*"
      title={imageImport.expression ? "Upload persona sprite" : "Upload persona picture"}
      description={imageImport.expression ? "Choose, paste, or drop an image for this expression." : "Choose, paste, or drop a persona picture."}
      onClose={closeImport} onImport={(images, context) => uploadImage(images[0]!, imageImport, context)} />}
  </section>;
}
