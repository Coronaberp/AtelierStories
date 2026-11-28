import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { LANGUAGE_OPTIONS } from "@/lib/languages";

export interface LanguageSelectDialogProps {
  open: boolean;
  onSelect: (language: string | null) => void;
  onClose: () => void;
  title?: string;
  /** If true, show a "Skip / No language" option */
  allowSkip?: boolean;
}

export function LanguageSelectDialog({
  open,
  onSelect,
  onClose,
  title,
  allowSkip,
}: LanguageSelectDialogProps) {
  const { t } = useTranslation("editor");

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent data-vn-dialog-surface="structured" aria-describedby={undefined} className="max-w-md">
        <DialogTitle className="pr-9">
          {title ?? t("extra.selectLanguage")}
        </DialogTitle>

        {/* Language grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {LANGUAGE_OPTIONS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => {
                onSelect(lang.code);
                onClose();
              }}
              className="flex items-center gap-3 rounded-xl border border-border p-3 hover:bg-accent transition-colors cursor-pointer"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-bold">
                {lang.short}
              </span>
              <span className="text-sm font-medium text-foreground">
                {lang.label}
              </span>
            </button>
          ))}
        </div>

        {/* Skip button */}
        {allowSkip && (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              onClose();
            }}
            className="mt-4 w-full rounded-xl border border-border p-3 text-sm text-muted-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            {t("variantBar.skip", "Skip")}
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
