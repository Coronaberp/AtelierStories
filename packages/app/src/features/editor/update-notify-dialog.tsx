import { ModalHeader } from "../../components/ui/modal-surface";
import { ModalFrame, ModalPanel } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Megaphone, X } from "lucide-react";
import { FieldError } from "@/components/ui/field-error";
import { MAX_WORLD_UPDATE_CONTENT, MAX_WORLD_UPDATE_TITLE } from "@yumina/shared";
import { postWorldUpdateNote } from "./world-update-note";

interface UpdateNotifyDialogProps {
  worldId: string;
  worldName: string;
  onClose: () => void;
  /**
   * True when this save was HELD for re-review (material change to a published
   * card). The note is then parked on the held edit and posted to players only
   * when an admin approves it — instead of being posted to players right away.
   */
  held?: boolean;
}

export function UpdateNotifyDialog({ worldId, worldName, onClose, held = false }: UpdateNotifyDialogProps) {
  const { t } = useTranslation("editor");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isMajor, setIsMajor] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNotify = async () => {
    if (!title.trim()) return;
    setSending(true);
    setError(null);
    try {
      const apiBase = import.meta.env.VITE_API_URL || "";
      await postWorldUpdateNote({
        worldId,
        title,
        content,
        isMajor,
        held,
        apiBase,
      });
      onClose();
    } catch {
      setError(t("updateNotify.failed"));
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalFrame onDismiss={onClose}>
        <ModalPanel aria-label={t("updateNotify.title")} overlayClassName="z-50" className="max-w-md p-6 gap-0 z-50">
        <ModalHeader asChild><div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold text-foreground">{t("updateNotify.title")}</h3>
          </div>
          <button data-vn-dialog-close="" aria-label={t("common:action.close", "Close")} onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div></ModalHeader>

        {held && (
          <p className="text-sm text-muted-foreground mb-4">
            {t("updateNotify.heldDescription", { worldName, defaultValue: "These changes need review. Write a note for your players — it'll be posted when your update is approved and goes live." })}
          </p>
        )}

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("updateNotify.placeholder")}
          aria-label={t("updateNotify.placeholder")}
          maxLength={MAX_WORLD_UPDATE_TITLE}
          className="w-full rounded-lg border border-border bg-inset px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
        />

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t("updateNotify.detailsPlaceholder")}
          aria-label={t("updateNotify.detailsPlaceholder")}
          maxLength={MAX_WORLD_UPDATE_CONTENT}
          rows={4}
          disabled={sending}
          className="mt-3 w-full resize-none rounded-lg border border-border bg-inset px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
        />

        <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
          <Checkbox

            checked={isMajor}
            onCheckedChange={(checked) => setIsMajor((checked === true))}
            disabled={sending}
            className="rounded border-border bg-inset text-primary focus:ring-ring"
          />
          {t("updateNotify.majorUpdate")}
        </label>

        <FieldError id="update-notify-error" message={error} />

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {t("updateNotify.skip")}
          </button>
          <button
            onClick={handleNotify}
            disabled={!title.trim() || sending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {sending
              ? t("updateNotify.sending")
              : held
                ? t("updateNotify.heldNotify", { defaultValue: "Save note for players" })
                : t("updateNotify.notify")}
          </button>
        </div>
      </ModalPanel>
    </ModalFrame>
  );
}
