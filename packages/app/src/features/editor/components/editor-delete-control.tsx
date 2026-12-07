import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Check, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { feedback } from "@/lib/feedback";
import { durationFor } from "@/lib/feedback-policy";
import { useEditorStore } from "@/stores/editor";

export function EditorDeleteControl({ onClick, ...props }: ComponentProps<typeof HoldToConfirm>) {
  const { t } = useTranslation("common");
  const [receipt, setReceipt] = useState<{ undo: () => void } | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  if (receipt) return <span className="delete-receipt">
    <span role="status"><Check size={14} />{t("action.deleted")}</span>
    <button type="button" onClick={event => { event.stopPropagation(); receipt.undo(); }}><Undo2 size={13} />{t("action.undo")}</button>
  </span>;
  return <HoldToConfirm {...props} data-editor-control="mutate" onClick={event => {
    const before = useEditorStore.getState();
    if (before.editingLocked || before.guestMode) return;
    onClick?.(event);
    const after = useEditorStore.getState();
    if (after.worldDraft === before.worldDraft || after._past.at(-1) !== before.worldDraft) return;
    const valid = () => {
      const current = useEditorStore.getState();
      return current.worldDraft === after.worldDraft && current._past === after._past && current.serverWorldId === after.serverWorldId;
    };
    requestAnimationFrame(() => {
      if (!valid()) return;
      let dismiss: (() => void) | undefined;
      const finish = () => {
        clearTimeout(timer);
        unsubscribe();
        if (mounted.current) setReceipt(null);
        dismiss?.();
      };
      const undo = () => { if (valid()) useEditorStore.getState().undo(); };
      const unsubscribe = useEditorStore.subscribe(() => { if (!valid()) finish(); });
      const timer = setTimeout(finish, durationFor("undo"));
      if (mounted.current) setReceipt({ undo });
      else dismiss = feedback.undo(t("action.deleted"), undo);
    });
  }} />;
}
