import { useTranslation } from "react-i18next";
import { Download, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useCardExportOptions, type CardExportOptions } from "./use-card-export-options";

interface ExportCardMenuProps extends CardExportOptions {
  size?: "sm" | "md";
  className?: string;
}

export function ExportCardMenu({ worldId, worldName, size = "md", disabled, className }: ExportCardMenuProps) {
  const { t } = useTranslation("editor");
  const { busy, options } = useCardExportOptions({ worldId, worldName, disabled });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled || !worldId || busy}
          title={!worldId ? t("versionHistory.needsServerSave", { defaultValue: "Save the world first" }) : undefined}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-40",
            size === "sm" ? "h-9 px-2.5 text-xs" : "px-3 py-2 text-sm",
            className,
          )}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          {t("shell.exportCard", { defaultValue: "Export card" })}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
