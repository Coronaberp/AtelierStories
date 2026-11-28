import { HoldToConfirm } from "../ui/hold-to-confirm";
import { AlertCircle, Check, Loader2, X } from "lucide-react";
import i18n from "@/lib/i18n";

export type PillKind = "plain" | "error" | "progress" | "persistent";

export interface PillAction {
  requireHold?: boolean;
  label: string;
  onClick: () => void;
}

export interface PillProps {
  kind: PillKind;
  completed?: boolean;
  text: string;
  action?: PillAction;
  /** Body-tap dismissal is disabled when expanded so text can be selected. */
  onClose?: () => void;
  /** Persistent notices and expanded save errors need explicit dismissal. */
  showClose?: boolean;
  /** Spinner for in-flight progress. */
  busy?: boolean;
  /** Actionable save failures retain the complete, selectable explanation. */
  expanded?: boolean;
}

/**
 * The one feedback shape. Rendered by lib/feedback.tsx inside Sonner's <li>.
 * Styling lives in globals.css under "Feedback pills".
 */
export function Pill({ kind, completed, text, action, onClose, showClose, busy, expanded }: PillProps) {
  const closeLabel = (i18n.t as (k: string, o?: Record<string, unknown>) => string)("common:action.close", {
    defaultValue: "Close",
  });
  return (
    <div className="yp-pill" data-kind={kind} data-expanded={expanded || undefined} onClick={kind === "persistent" || expanded ? undefined : onClose}>
      {kind === "error" && <AlertCircle className="yp-pill-icon" aria-hidden="true" />}
      {completed && <Check className="yp-pill-icon" aria-hidden="true" />}
      {busy && <Loader2 className="yp-pill-icon yp-pill-spin" aria-hidden="true" />}
      <span className="yp-pill-text">{text}</span>
      {action && (
        <HoldToConfirm requireHold={!!action.requireHold}
          type="button"
          className="yp-pill-action"
          onClick={(e) => {
            e.stopPropagation();
            action.onClick();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose?.();
          }}
        >
          {action.label}
        </HoldToConfirm>
      )}
      {showClose && (
        <button
          type="button"
          className="yp-pill-close"
          aria-label={closeLabel}
          onClick={(e) => {
            e.stopPropagation();
            onClose?.();
          }}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
