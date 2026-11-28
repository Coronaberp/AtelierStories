import { createFileRoute } from "@tanstack/react-router";
import { Suspense, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useEditorStore } from "@/stores/editor";
import { lazyRouteComponent } from "@/lib/lazy-route-component";
import { useUnsavedChangesGuard } from "@/features/editor/use-unsaved-changes-guard";
import { UnsavedChangesDialog } from "@/features/editor/unsaved-changes-dialog";

const EditorShell = lazyRouteComponent(
  () => import("@/features/editor/editor-shell"),
  (m) => m.EditorShell
);

const StudioShell = lazyRouteComponent(
  () => import("@/features/studio/studio-shell"),
  (m) => m.StudioShell
);

function WorldEditPage() {
  const { worldId } = Route.useParams();
  const loadWorld = useEditorStore((s) => s.loadWorld);
  const loadingWorld = useEditorStore((s) => s.loadingWorld);
  const serverWorldId = useEditorStore((s) => s.serverWorldId);
  const isDirty = useEditorStore((s) => s.isDirty);
  const editingLocked = useEditorStore((s) => s.editingLocked);
  const setReadOnlyInspect = useEditorStore((s) => s.setReadOnlyInspect);
  // Block SPA navigation + browser close when there are unsaved changes
  const blocker = useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    loadWorld(worldId);
    return () => { useEditorStore.getState().stopAutosave(); };
  }, [worldId, loadWorld]);

  useEffect(() => {
    setReadOnlyInspect(editingLocked);
    return () => setReadOnlyInspect(false);
  }, [editingLocked, setReadOnlyInspect]);

  // Show spinner while loading or before the correct world is in the store
  if (loadingWorld || serverWorldId !== worldId) {
    return <LoadingSpinner />;
  }

  if (editingLocked) return (
    <Suspense fallback={<LoadingSpinner />}>
      <EditorShell />
    </Suspense>
  );

  return (
    <>
      <Suspense fallback={<LoadingSpinner />}>
        <StudioShell key={worldId} />
      </Suspense>
      <UnsavedChangesDialog blocker={blocker} />
    </>
  );
}

export const Route = createFileRoute("/app/worlds/$worldId/edit")({
  component: WorldEditPage,
});

function LoadingSpinner() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground/40" />
    </div>
  );
}
