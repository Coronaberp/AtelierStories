import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpen, LoaderCircle } from "lucide-react";
import { CroppedImage } from "@/lib/cover-crop";
import { LocalPublicationError, setLocalWorldPublication } from "@/lib/local-publication";
import { hasPublishableCover } from "@yumina/shared";
import type { WorldItem } from "@/stores/worlds";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface PublishWorldDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worlds: WorldItem[];
  onChanged: () => void;
}

function isPublic(world: WorldItem): boolean {
  return world.isPublished === true && world.status === "published" && world.visibility === "public";
}

export function PublishWorldDialog({ open, onOpenChange, worlds, onChanged }: PublishWorldDialogProps) {
  const { t } = useTranslation("discovery");
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ordered = [...worlds].sort((a, b) => Number(isPublic(a)) - Number(isPublic(b)) || a.name.localeCompare(b.name));

  function close() {
    if (busyId) return;
    setConfirmRemoval(null);
    setError(null);
    onOpenChange(false);
  }

  async function changePublication(world: WorldItem, published: boolean) {
    if (busyId) return;
    if (published && !hasPublishableCover(world.thumbnailUrl)) {
      setError(t("publishCoverRequired"));
      return;
    }
    if (published && !hasPublishableCover(world.bannerImageUrl)) {
      setError(t("publishBannerRequired"));
      return;
    }
    setBusyId(world.id);
    setError(null);
    try {
      await setLocalWorldPublication(world.id, published);
      setConfirmRemoval(null);
      onOpenChange(false);
      onChanged();
    } catch (error) {
      setError(t(error instanceof LocalPublicationError && error.code === "COVER_REQUIRED"
        ? "publishCoverRequired" : error instanceof LocalPublicationError && error.code === "BANNER_REQUIRED"
          ? "publishBannerRequired" : published ? "publishError" : "unpublishError"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); else onOpenChange(true); }}>
      <DialogContent mobileSheet className="discovery-publish-dialog">
        <DialogHeader>
          <DialogTitle>{t("publishTitle")}</DialogTitle>
          <DialogDescription>{t("publishDescription")}</DialogDescription>
        </DialogHeader>
        {error && <p className="discovery-publish-dialog__error" role="alert">{error}</p>}
        {ordered.length === 0 ? (
          <div className="discovery-publish-dialog__empty">
            <BookOpen size={28} strokeWidth={1.4} />
            <p>{t("publishEmpty")}</p>
            <button type="button" className="discovery-button discovery-button--primary" onClick={() => { close(); void navigate({ to: "/app/worlds/create" }); }}>{t("createWorld")}</button>
          </div>
        ) : (
          <div className="discovery-publish-dialog__list">
            {ordered.map((world) => {
              const published = isPublic(world);
              const hasCover = hasPublishableCover(world.thumbnailUrl);
              const hasBanner = hasPublishableCover(world.bannerImageUrl);
              const missingImages = !published && (!hasCover || !hasBanner);
              const missingImageHints = !published ? [
                !hasCover ? `publish-cover-required-${world.id}` : null,
                !hasBanner ? `publish-banner-required-${world.id}` : null,
              ].filter((value): value is string => value !== null).join(" ") : undefined;
              const missingImageTitle = [
                !hasCover ? t("publishCoverRequired") : null,
                !hasBanner ? t("publishBannerRequired") : null,
              ].filter(Boolean).join(" ");
              const removing = confirmRemoval === world.id;
              return (
                <div className="discovery-publish-dialog__row" key={world.id}>
                  <span className="discovery-publish-dialog__cover" aria-hidden="true">
                    {hasCover ? <CroppedImage src={world.thumbnailUrl!} alt="" crop={world.coverCrop} width={96} height={128} /> : <BookOpen size={22} strokeWidth={1.4} />}
                  </span>
                  <span className="discovery-publish-dialog__identity">
                    <strong>{world.name}</strong>
                    <small>{t(published ? "publishedLabel" : "unpublishedLabel")}</small>
                    {!published && !hasCover && <small id={`publish-cover-required-${world.id}`} className="discovery-publish-dialog__hint">{t("publishCoverRequired")}</small>}
                    {!published && !hasBanner && <small id={`publish-banner-required-${world.id}`} className="discovery-publish-dialog__hint">{t("publishBannerRequired")}</small>}
                  </span>
                  {removing ? (
                    <div className="discovery-publish-dialog__confirm">
                      <strong>{t("confirmUnpublish")}</strong>
                      <p>{t("confirmUnpublishDescription")}</p>
                      <div>
                        <button type="button" className="discovery-publish-dialog__cancel" onClick={() => setConfirmRemoval(null)}>{t("cancel")}</button>
                        <button type="button" className="discovery-publish-dialog__action discovery-publish-dialog__action--remove" disabled={!!busyId} onClick={() => void changePublication(world, false)}>
                          {busyId === world.id && <LoaderCircle className="discovery-spin" size={15} />}{t(busyId === world.id ? "unpublishing" : "unpublishWorld")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className={`discovery-publish-dialog__action${missingImages ? " discovery-publish-dialog__action--needs-cover" : ""}`} disabled={!!busyId || missingImages} aria-describedby={missingImageHints || undefined} title={missingImages ? missingImageTitle : undefined} onClick={() => published ? setConfirmRemoval(world.id) : void changePublication(world, true)}>
                      {busyId === world.id && <LoaderCircle className="discovery-spin" size={15} />}{t(busyId === world.id ? "publishing" : published ? "unpublishWorld" : "publishWorld")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
