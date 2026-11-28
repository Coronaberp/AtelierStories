import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Share2 } from "lucide-react";
import { MAX_PLAYTHROUGH_TITLE, MAX_PLAYTHROUGH_NOTE } from "@yumina/shared";
import { createPlaythrough } from "@/lib/playthroughs";
import { feedback } from "@/lib/feedback";
import { FieldError } from "@/components/ui/field-error";

interface SharePlaythroughModalProps {
  open: boolean;
  worldId: string;
  sessionId: string;
  defaultTitle?: string;
  /** "unlisted" = private friend-only DM share (not listed on Discover);
   *  "public" (default) = listed on the card's hub page. */
  visibility?: "public" | "unlisted";
  onClose: () => void;
  onShared?: (id: string) => void;
}

export function SharePlaythroughModal({
  open,
  worldId,
  sessionId,
  defaultTitle = "",
  visibility = "public",
  onClose,
  onShared,
}: SharePlaythroughModalProps) {
  const { t } = useTranslation("chat");
  const titleId = useId();
  const noteId = useId();
  const [title, setTitle] = useState(defaultTitle);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const handleShare = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      // R4: validation sits next to the field it is about.
      setTitleError(t("share.titleRequired"));
      return;
    }
    setTitleError(null);
    setFormError(null);
    setSubmitting(true);
    try {
      const { id } = await createPlaythrough(worldId, {
        sessionId,
        title: trimmed,
        note: note.trim() || undefined,
        visibility,
      });
      // The snapshot itself lands out of view (the card's page, or a DM), so a
      // plain neutral pill is the only trace the share happened.
      feedback.notice(t("share.shared"));
      onShared?.(id);
      onClose();
    } catch (e) {
      // The form is still open — the error belongs inside it, not in a pill.
      setFormError(e instanceof Error ? e.message : t("share.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent data-vn-dialog-surface="structured" aria-describedby={undefined} overlayClassName="z-[95]" className="z-[95] max-w-md gap-0 p-0 sm:p-0">
        <div className="p-5">
          <div className="mb-4 flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
              <Share2 className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <DialogTitle className="pr-9">
                {visibility === "unlisted" ? t("share.titlePrivate") : t("share.title")}
              </DialogTitle>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                {visibility === "unlisted" ? t("share.subtitlePrivate") : t("share.subtitle")}
              </p>
            </div>
          </div>

          <div className="mb-1 flex items-baseline justify-between">
            <label htmlFor={titleId} className="text-xs font-medium text-muted-foreground">{t("share.titleLabel")}</label>
            <span className="text-[10px] tabular-nums text-muted-foreground/30">
              {title.length}/{MAX_PLAYTHROUGH_TITLE}
            </span>
          </div>
          <input id={titleId}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (titleError) setTitleError(null);
            }}
            maxLength={MAX_PLAYTHROUGH_TITLE}
            aria-invalid={!!titleError}
            aria-describedby={titleError ? "playthrough-title-error" : undefined}
            className="h-9 w-full rounded-lg border border-white/[0.08] bg-black/30 px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/30 focus:border-primary/45 focus:bg-black/40"
          />
          <div className="mb-4">
            <FieldError id="playthrough-title-error" message={titleError} />
          </div>

          <div className="mb-1 flex items-baseline justify-between">
            <label htmlFor={noteId} className="text-xs font-medium text-muted-foreground">{t("share.noteLabel")}</label>
            <span className="text-[10px] tabular-nums text-muted-foreground/30">
              {note.length}/{MAX_PLAYTHROUGH_NOTE}
            </span>
          </div>
          <textarea id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={MAX_PLAYTHROUGH_NOTE}
            placeholder={t("share.notePlaceholder")}
            rows={3}
            className="mb-5 w-full resize-none rounded-lg border border-white/[0.08] bg-black/30 px-3 py-2 text-sm leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground/30 focus:border-primary/45 focus:bg-black/40"
          />

          {formError && (
            <div className="mb-3 -mt-2">
              <FieldError message={formError} />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            >
              {t("share.cancel")}
            </button>
            <button
              onClick={() => void handleShare()}
              disabled={submitting || !title.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-[0_0_18px_rgba(212,194,146,0.18)] transition-all hover:bg-primary/90 hover:shadow-[0_0_26px_rgba(212,194,146,0.3)] disabled:opacity-40 disabled:shadow-none"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
              {t("share.confirm")}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
