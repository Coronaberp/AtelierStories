import { useEffect, useRef, useState } from "react";
import { Compass, EyeOff, Loader2, LockOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { confirmAction } from "@/components/ui/global-confirm-dialog";
import { useEdition } from "@/edition/edition";
import { useSession } from "@/lib/auth-client";
import { feedback } from "@/lib/feedback";
import { LocalPublicationError, publishLocalWorldUpdate, setLocalWorldPublication } from "@/lib/local-publication";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor";
import { useWorldsStore } from "@/stores/worlds";
import { hasPublishableCover } from "@yumina/shared";

const apiBase = import.meta.env.VITE_API_URL || "";

/** The local installation publishes directly, without the hosted review flow. */
export function LocalPublicationControl({ size = "md", className, showUnavailable = false, updateOnly = false }: {
  size?: "sm" | "md";
  className?: string;
  showUnavailable?: boolean;
  updateOnly?: boolean;
}) {
  const { t } = useTranslation("discovery");
  const { t: editorT } = useTranslation("editor");
  const { edition } = useEdition();
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const worldId = useEditorStore((state) => state.serverWorldId);
  const published = useEditorStore((state) => state.worldIsPublished);
  const pendingEdit = useEditorStore((state) => state.pendingEdit);
  const saving = useEditorStore((state) => state.saving);
  const loading = useEditorStore((state) => state.loadingWorld);
  const guestMode = useEditorStore((state) => state.guestMode);
  const readOnlyInspect = useEditorStore((state) => state.readOnlyInspect);
  const editingLocked = useEditorStore((state) => state.editingLocked);
  const cover = useEditorStore((state) => state.worldDraft.avatar);
  const banner = useEditorStore((state) => state.worldDraft.bannerImageUrl);
  const readOnly = guestMode || readOnlyInspect || editingLocked;
  const hasPendingUpdate = published && !!pendingEdit;
  const needsCover = !published && !hasPublishableCover(cover);
  const needsBanner = !published && !hasPublishableCover(banner);
  const knownCreatorId = useWorldsStore((state) => state.worlds.find((world) => world.id === worldId)?.creatorId);
  const [ownership, setOwnership] = useState<{ worldId: string; creatorId: string } | null>(null);
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const pending = pendingTarget !== null;
  const pendingRef = useRef(false);
  const creatorId = knownCreatorId ?? (ownership?.worldId === worldId ? ownership.creatorId : undefined);

  useEffect(() => {
    if (edition !== "local" || !worldId || !userId || (readOnly && !showUnavailable) || (updateOnly && !hasPendingUpdate)) return;
    if (knownCreatorId) {
      setOwnership({ worldId, creatorId: knownCreatorId });
      return;
    }
    // Direct editor links and nonrepresentative variants may not be in the
    // library list. A lean detail read still verifies ownership in those cases.
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}?preview=true`, {
          credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) return;
        const body = await response.json();
        if (!controller.signal.aborted && body?.data?.id === worldId && typeof body.data.creatorId === "string") {
          setOwnership({ worldId, creatorId: body.data.creatorId });
        }
      } catch { /* The control stays hidden until ownership is known. */ }
    })();
    return () => controller.abort();
  }, [edition, worldId, userId, readOnly, knownCreatorId, showUnavailable, updateOnly, hasPendingUpdate]);

  if (edition !== "local" || loading || (updateOnly && !hasPendingUpdate)) return null;
  if (!showUnavailable && (!userId || readOnly || (worldId && creatorId !== userId))) return null;

  const unlockCard = async () => {
    if (!worldId || !userId || creatorId !== userId || !editingLocked || unlocking) return;
    setUnlocking(true);
    try {
      if (!await useWorldsStore.getState().setEditingLocked(worldId, false)) return;
      // The stored lock can be off while an operator lock still applies. Read
      // the effective state before enabling editor writes or publication.
      const response = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}?preview=true`, {
        credentials: "include", cache: "no-store",
      });
      const body = response.ok ? await response.json() : null;
      if (body?.data?.id !== worldId || body.data.creatorId !== userId || body.data.editingLocked !== false) {
        throw new Error("The card remains locked");
      }
      if (useEditorStore.getState().serverWorldId === worldId) {
        useEditorStore.setState({ editingLocked: false, readOnlyInspect: false });
      }
    } catch {
      useWorldsStore.getState().invalidate();
      feedback.error(t("overviewUnlockError"));
    } finally {
      setUnlocking(false);
    }
  };

  const togglePublication = async (publishUpdate = false) => {
    if (!worldId || pendingRef.current) return;
    const current = useEditorStore.getState();
    if (current.serverWorldId !== worldId || current.saving || current.loadingWorld || current.guestMode || current.readOnlyInspect || current.editingLocked) return;
    if (publishUpdate && (!current.worldIsPublished || !current.pendingEdit)) return;
    const nextPublished = publishUpdate || !current.worldIsPublished;
    if (nextPublished && !publishUpdate && !hasPublishableCover(current.worldDraft.avatar)) {
      feedback.error(t("publishCoverRequired"));
      return;
    }
    if (nextPublished && !publishUpdate && !hasPublishableCover(current.worldDraft.bannerImageUrl)) {
      feedback.error(t("publishBannerRequired"));
      return;
    }
    pendingRef.current = true;
    setPendingTarget(nextPublished);
    let ownsSaveLock = false;
    try {
      if (!nextPublished && !await confirmAction(t("confirmUnpublishDescription"), {
        title: t("confirmUnpublish"), confirmLabel: t("unpublishWorld"),
      })) return;
      if (nextPublished && current.isDirty && !await current.saveDraft()) return;
      const ready = useEditorStore.getState();
      if (ready.serverWorldId !== worldId || ready.loadingWorld || ready.saving || ready.guestMode || ready.readOnlyInspect || ready.editingLocked) return;
      if (nextPublished && ready.isDirty) {
        feedback.error(editorT("localPublication.changedWhileSaving", { defaultValue: "Save your latest changes before publishing." }));
        return;
      }
      // Prevent autosave or Ctrl+S racing the publication's updatedAt change.
      useEditorStore.setState({ saving: true });
      ownsSaveLock = true;
      if (publishUpdate) {
        if (!ready.pendingEdit) return;
        await publishLocalWorldUpdate(worldId, ready.pendingEdit.updatedAt);
        if (useEditorStore.getState().serverWorldId === worldId) {
          await useEditorStore.getState().refreshWorldSchema();
        }
        useWorldsStore.getState().invalidate();
        return;
      }
      const result = await setLocalWorldPublication(worldId, nextPublished);
      if (useEditorStore.getState().serverWorldId === worldId) {
        useEditorStore.setState({
          worldIsPublished: result.isPublished,
          worldStatus: result.status,
          baseUpdatedAt: result.updatedAt,
        });
        await useEditorStore.getState().refreshWorldStatus();
      }
      useWorldsStore.getState().invalidate();
    } catch (error) {
      if (error instanceof LocalPublicationError && error.code === "PENDING_EDIT_CHANGED") {
        if (useEditorStore.getState().serverWorldId === worldId) await useEditorStore.getState().refreshWorldSchema();
        feedback.error(editorT("save.staleWorldToast"));
        return;
      }
      feedback.error(t(error instanceof LocalPublicationError && error.code === "COVER_REQUIRED"
        ? "publishCoverRequired" : error instanceof LocalPublicationError && error.code === "BANNER_REQUIRED"
          ? "publishBannerRequired" : nextPublished ? "publishError" : "unpublishError"));
    } finally {
      if (ownsSaveLock && useEditorStore.getState().serverWorldId === worldId) {
        useEditorStore.setState({ saving: false });
      }
      pendingRef.current = false;
      setPendingTarget(null);
    }
  };

  const label = !pending && hasPendingUpdate
    ? editorT("review.pendingEdit.publishBtn")
    : t(pending ? pendingTarget ? "publishing" : "unpublishing" : published ? "unpublishWorld" : "publishWorld");
  const Icon = pending ? Loader2 : published && !hasPendingUpdate ? EyeOff : Compass;
  const buttonClassName = cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-40",
    size === "sm" ? "h-9 px-2.5 text-xs" : "px-3 py-2 text-sm",
    className,
  );
  if (showUnavailable) {
    const reason = !userId || guestMode ? "overviewPublishSignIn"
      : !worldId ? "overviewPublishSaveFirst"
      : creatorId === undefined ? "overviewCheckingOwner"
      : creatorId !== userId ? "overviewPublishCreatorOnly"
      : editingLocked ? "overviewPublishLocked"
      : readOnlyInspect ? "overviewPublishReadOnly"
      : needsCover ? "publishCoverRequired"
      : needsBanner ? "publishBannerRequired"
      : null;
    if (reason === "overviewPublishLocked") {
      return (
        <div className="flex flex-col items-start gap-2">
          <button type="button" className={buttonClassName} onClick={() => void unlockCard()} disabled={unlocking} aria-busy={unlocking || undefined}>
            {unlocking ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />}
            {t("overviewUnlockCard")}
          </button>
          <p className="max-w-xs text-xs leading-5 text-muted-foreground">{t(reason)}</p>
        </div>
      );
    }
    if (reason) {
      return (
        <div className="flex flex-col items-start gap-2">
          <button type="button" className={buttonClassName} disabled aria-label={label} title={t(reason)}>
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />{label}
          </button>
          <p className="max-w-xs text-xs leading-5 text-muted-foreground">{t(reason)}</p>
        </div>
      );
    }
  }
  const primaryAction = (
    <button
      type="button"
      onClick={() => void togglePublication(hasPendingUpdate)}
      disabled={!worldId || saving || pending || needsCover || needsBanner}
      aria-label={label}
      aria-busy={pending || undefined}
      title={!worldId ? editorT("versionHistory.needsServerSave") : needsCover ? t("publishCoverRequired") : needsBanner ? t("publishBannerRequired") : hasPendingUpdate ? editorT("review.pendingEdit.publishBtn") : published ? t("confirmUnpublish") : t("publishAction")}
      className={buttonClassName}
    >
      <Icon className={cn("h-3.5 w-3.5 shrink-0", pending && "animate-spin")} aria-hidden="true" />
      <span className={size === "sm" && !updateOnly ? "hidden min-[640px]:inline" : undefined}>{label}</span>
    </button>
  );
  if (!showUnavailable || !hasPendingUpdate) return primaryAction;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {primaryAction}
      <button type="button" className={buttonClassName} disabled={saving || pending} onClick={() => void togglePublication()}>
        <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{t("unpublishWorld")}
      </button>
    </div>
  );
}
