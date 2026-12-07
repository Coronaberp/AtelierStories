import { createFileRoute } from "@tanstack/react-router";
import { Suspense, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useEditorStore } from "@/stores/editor";
import { getSessionSafe } from "@/lib/auth-client";
import { lazyRouteComponent } from "@/lib/lazy-route-component";
import { useUnsavedChangesGuard } from "@/features/editor/use-unsaved-changes-guard";
import { UnsavedChangesDialog } from "@/features/editor/unsaved-changes-dialog";

const StudioShell = lazyRouteComponent(
  () => import("@/features/studio/studio-shell"),
  (m) => m.StudioShell
);

function WorldEditPage() {
  const { worldId } = Route.useParams();
  const { guestView } = Route.useRouteContext();
  const loadWorld = useEditorStore((s) => s.loadWorld);
  const loadingWorld = useEditorStore((s) => s.loadingWorld);
  const serverWorldId = useEditorStore((s) => s.serverWorldId);
  const isDirty = useEditorStore((s) => s.isDirty);
  const editingLocked = useEditorStore((s) => s.editingLocked);
  const guestMode = useEditorStore((s) => s.guestMode);
  const setGuestMode = useEditorStore((s) => s.setGuestMode);
  // Block SPA navigation + browser close when there are unsaved changes
  const blocker = useUnsavedChangesGuard(isDirty && !editingLocked && !guestView);

  useEffect(() => {
    setGuestMode(guestView);
    return () => setGuestMode(false);
  }, [guestView, setGuestMode]);

  useEffect(() => {
    loadWorld(worldId);
    return () => { useEditorStore.getState().stopAutosave(); };
  }, [worldId, loadWorld]);

  // Show spinner while loading or before the correct world is in the store
  if (loadingWorld || serverWorldId !== worldId || guestMode !== guestView) {
    return <LoadingSpinner />;
  }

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
  beforeLoad: async () => {
    const session = await getSessionSafe();
    return { guestView: !session.data };
  },
  component: WorldEditPage,
});

function LoadingSpinner() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground/40" />
    </div>
  );
}
