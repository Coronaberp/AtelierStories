import { useMemo, useState } from "react";
import { readCardShowcase, updateCardShowcase, type CardShowcase as CardShowcaseData } from "@yumina/engine";
import { useEditorStore } from "@/stores/editor";
import { CardShowcase } from "@/components/card-showcase";
import { ShowcaseContentEditor } from "../components/showcase-content-editor";

export function CharacterShowcaseSection() {
  const world = useEditorStore(s => s.worldDraft);
  const cover = world.avatar;
  const readOnly = useEditorStore(s => s.readOnlyInspect || s.guestMode);
  const setField = useEditorStore(s => s.setField);
  const [error, setError] = useState("");
  const parsed = useMemo(() => {
    try { return { config: readCardShowcase(world.cardShowcase), error: "" }; }
    catch { return { config: { html: "", css: "" }, error: "The saved card showcase could not be read. Ask Studio to repair its HTML/CSS settings." }; }
  }, [world.cardShowcase]);
  function commit(field: keyof CardShowcaseData, value: string) {
    const current = useEditorStore.getState();
    if (current.readOnlyInspect || current.guestMode) return;
    try {
      setField("cardShowcase", updateCardShowcase(current.worldDraft.cardShowcase, { [field]: value }));
      setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to update the card showcase."); }
  }
  return <div className="showcase-workspace flex h-full min-h-0 min-w-0 flex-col">
    <header className="shrink-0 border-b border-border bg-card px-6 py-4">
      <h1 className="text-[22px] font-bold tracking-tight text-foreground">Character showcase</h1>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Design the public profile for this story card with HTML and CSS. It appears on the card’s details page.</p>
    </header>
    <div className="showcase-scroll min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
      {(error || parsed.error) && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 p-3 text-xs text-destructive">{error || parsed.error}</p>}
      <div className="grid min-w-0 gap-6 pb-8 xl:grid-cols-2">
        <ShowcaseContentEditor key={world.id} config={parsed.config} commit={commit} readOnly={readOnly || !!parsed.error} />
        <section aria-label="Card profile preview" className="min-w-0 self-start overflow-hidden rounded-xl border border-border bg-card/40">
          <div className="border-b border-border px-4 py-3 text-xs font-medium text-muted-foreground">Card profile preview</div>
          <CardShowcase hideScrollbar showcase={parsed.config} name={world.name} description={world.description} cover={cover} title="Card showcase preview" />
        </section>
      </div>
    </div>
  </div>;
}
