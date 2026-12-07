import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileJson, Image as ImageIcon } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { downloadWorldJSON, downloadWorldPNG } from "@/lib/download-world";
import { feedback } from "@/lib/feedback";
import { useEditorStore } from "@/stores/editor";
import { confirmPreflightWarnings, preflightIssueSummary, runStudioPreflight } from "@/features/studio/lib/preflight";

export interface CardExportOptions {
  worldId: string | null;
  worldName?: string;
  disabled?: boolean;
}

export function useCardExportOptions({ worldId, worldName, disabled }: CardExportOptions) {
  const { t } = useTranslation("editor");
  const [busy, setBusy] = useState(false);
  const isDirty = useEditorStore((s) => s.isDirty);
  const saveDraft = useEditorStore((s) => s.saveDraft);

  const run = async (kind: "png" | "json") => {
    if (!worldId || disabled || busy) return;
    setBusy(true);
    try {
      if (isDirty) {
        const saved = await saveDraft();
        if (!saved) throw new Error("Failed to save the draft before export.");
      }
      const preflight = await runStudioPreflight(worldId);
      if (preflight.blockingErrors.length) {
        feedback.error(`Fix these preflight errors before export:\n${preflightIssueSummary(preflight.blockingErrors)}`);
        return;
      }
      if (!await confirmPreflightWarnings(preflight.warnings, "export")) return;
      if (kind === "png") await downloadWorldPNG(worldId, worldName || undefined);
      else await downloadWorldJSON(worldId, worldName || undefined);
    } catch (err) {
      feedback.error(err instanceof Error ? err.message : t("shell.exportCardFailed", { defaultValue: "Export failed" }));
    } finally {
      setBusy(false);
    }
  };

  const options = (
    <>
      <DropdownMenuItem disabled={disabled || !worldId || busy} onSelect={() => void run("png")} className="gap-2 text-xs">
        <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
        {t("shell.exportCardPng", { defaultValue: "PNG card" })}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={disabled || !worldId || busy} onSelect={() => void run("json")} className="gap-2 text-xs">
        <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
        {t("shell.exportCardJson", { defaultValue: "JSON" })}
      </DropdownMenuItem>
    </>
  );
  return { busy, options };
}
