import { StoryPersonaReview } from "@/features/personas/story-persona-review";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronDown, ChevronRight, Loader2, Plus, Trash2 } from "lucide-react";
import type { PersonaPreset } from "@yumina/engine";
import type { PersonaSpriteExpression } from "@yumina/shared";
import { useEditorStore } from "@/stores/editor";
import { useAssetStore } from "@/stores/assets";
import { resolveImageUrl } from "@/lib/asset-url";
import { PersonaStartingStats } from "./persona-starting-stats";
import { PersonaSprites } from "./persona-sprites";
import "./persona-editor.css";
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

export function addPersonaPreset(): string | undefined {
  const state = useEditorStore.getState();
  const presets = state.worldDraft.personaPresets ?? EMPTY;
  if (presets.length >= 50 || state.readOnlyInspect || state.editingLocked || state.guestMode || state.loadingWorld) return;
  const id = crypto.randomUUID();
  state.setField("personaPresets", [...presets, { id, name: "New persona" }]);
  return id;
}

interface PersonasSectionProps {
  personaId?: string;
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
}

export function PersonasSection({ personaId, onOpen, onRemove }: PersonasSectionProps = {}) {
  const world = useEditorStore(s => s.worldDraft);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const presets = useEditorStore(s => s.worldDraft.personaPresets) ?? EMPTY;
  const review = presets.find(p => p.id === reviewId);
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
  function change(id: string, patch: Partial<PersonaPreset>) {
    const current = useEditorStore.getState();
    current.setField("personaPresets", (current.worldDraft.personaPresets ?? EMPTY).map(p => p.id === id ? { ...p, ...patch } : p));
  }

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
  const showList = !personaId && !!onOpen;
  const visiblePresets = personaId ? presets.filter(p => p.id === personaId) : presets;
  return <section aria-label={personaId ? "Persona settings" : "Personas"} className="persona-editor">
    {!personaId && <header className="persona-list-header">
      <div>
        <h2>Personas</h2>
        <p>Player characters available at the opening of this story.</p>
      </div>
      <button type="button" className="persona-add" disabled={locked || presets.length >= 50} onClick={() => {
        const id = addPersonaPreset();
        if (id) onOpen?.(id);
      }}><Plus size={16} aria-hidden="true" />Add persona</button>
    </header>}
    {!presets.length && <p className="persona-empty">Players can use their own persona. Add one to offer a character written for this story.</p>}
    {showList ? <ul className="persona-list">
      {presets.map(p => <li key={p.id}>
        <button type="button" onClick={() => onOpen(p.id)}>
          <Portrait persona={p} />
          <span>{p.name.trim() || "Unnamed persona"}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </li>)}
    </ul> : visiblePresets.map(p => <article key={p.id} className="persona-sheet">
      <header className="persona-identity">
        <button type="button" className="persona-photo" aria-label="Upload picture" title={worldId ? "Upload portrait" : "Save this card to upload a portrait"} disabled={disabled || !worldId || uploadingFor !== null} onClick={() => openImport(p.id)}>
          <Portrait persona={p} />
          <span className="persona-camera">{uploadingFor === `${p.id}:picture` ? <Loader2 className="animate-spin" size={13} /> : <Camera size={13} />}</span>
        </button>
        <label className="persona-name">
          <span>Name</span>
          <input aria-label="Persona name" maxLength={50} readOnly={locked} value={p.name} onChange={e => change(p.id, { name: e.target.value })} />
        </label>
        <HoldToConfirm disabled={locked} className="persona-delete" aria-label={`Remove ${p.name}`} title="Hold to remove persona" onClick={() => {
          setField("personaPresets", presets.filter(row => row.id !== p.id));
          onRemove?.(p.id);
        }}><Trash2 size={17} aria-hidden="true" /></HoldToConfirm>
      </header>
      <PersonaStartingStats persona={p} variables={world.variables} locked={locked} onChange={startingStats => change(p.id, { startingStats })} onConvert={() => setReviewId(p.id)} />
      <section className="persona-writing">
        <h3>Profile</h3>
        <div className="persona-writing-fields">
          {([["appearance", "Appearance", 2000], ["personality", "Personality", 2000], ["backstory", "Background", 5000]] as const).map(([key, label, max]) =>
            <label key={key}>
              <span>{label}</span>
              <textarea aria-label={`Persona ${label.toLowerCase()}`} readOnly={locked} value={p[key] ?? ""} maxLength={max} rows={key === "backstory" ? 4 : 3} onChange={e => change(p.id, { [key]: e.target.value })} />
            </label>
          )}
        </div>
      </section>
      <section className="persona-art">
        <h3>Artwork</h3>
        <details className="persona-image-link">
          <summary><span>Portrait URL</span><ChevronDown size={16} aria-hidden="true" /></summary>
          <input aria-label="Persona picture URL" type="url" readOnly={locked} value={p.avatarUrl ?? ""} maxLength={2048} onChange={e => change(p.id, { avatarUrl: e.target.value || null })} />
        </details>
        <PersonaSprites persona={p} disabled={disabled || !worldId} canRemove={!disabled} uploadingFor={uploadingFor} onUpload={expression => openImport(p.id, expression)} onRemove={expression => removeSprite(p.id, expression)} />
        {!worldId && <p className="persona-save-note">Save the card to upload artwork.</p>}
      </section>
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


function Portrait({ persona }: { persona: PersonaPreset }) {
  const url = persona.avatarUrl && resolveImageUrl(persona.avatarUrl);
  const initial = Array.from(persona.name.trim())[0];
  return <span aria-hidden="true" className="persona-portrait">
    {url ? <img src={url} alt="" /> : initial?.toLocaleUpperCase() || <Camera size={20} />}
  </span>;
}
