import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, LoaderCircle, RotateCcw, Trash2, X } from "lucide-react";
import "./message-delete-morph.css";

type Face = "idle" | "confirming" | "pending" | "done" | "error";

/** Arc's confirm-morph interaction, adapted to the compact chat action row. */
export function MessageDeleteMorph({ disabled, prompt, warning, deleteLabel, cancelLabel, pendingLabel, doneLabel, errorLabel, retryLabel, onConfirm }: {
  disabled: boolean;
  prompt: string;
  warning: string;
  deleteLabel: string;
  cancelLabel: string;
  pendingLabel: string;
  doneLabel: string;
  errorLabel: string;
  retryLabel: string;
  onConfirm: () => Promise<void>;
}) {
  const [face, setFace] = useState<Face>("idle");
  const [hovered, setHovered] = useState(false);
  const [hidden, setHidden] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLButtonElement>(null);
  const focusNext = useRef(false);
  const askedAt = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    (face === "idle" ? trigger.current : face === "confirming" || face === "error" ? answer.current : root.current)?.focus({ preventScroll: true });
  }, [face]);

  const dismiss = (restoreFocus: boolean) => {
    focusNext.current = restoreFocus;
    setFace("idle");
  };

  useEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", change);
    change();
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  useEffect(() => {
    if ((face !== "confirming" && face !== "done" && face !== "error") || hovered || hidden) return;
    const timer = window.setTimeout(() => dismiss(!!root.current?.contains(document.activeElement)), face === "confirming" ? 6000 : 5000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face, hovered, hidden]);
  useEffect(() => {
    if (face !== "confirming") return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) dismiss(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face]);
  useEffect(() => {
    if (disabled && face === "confirming") dismiss(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, face]);

  const run = async (retry = false) => {
    if (busy.current || disabled || (!retry && performance.now() - askedAt.current < 280)) return;
    busy.current = true;
    focusNext.current = !!root.current?.contains(document.activeElement);
    setFace("pending");
    try {
      await onConfirm();
      if (alive.current) { focusNext.current = !!root.current?.contains(document.activeElement); setFace("done"); }
    } catch {
      if (alive.current) { focusNext.current = !!root.current?.contains(document.activeElement); setFace("error"); }
    } finally { busy.current = false; }
  };

  return <div ref={root} className="message-delete-morph" data-state={face} tabIndex={-1}
    aria-busy={face === "pending" || undefined}
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onKeyDown={(event) => {
      if (event.key === "Escape" && face !== "idle" && face !== "pending") {
        event.preventDefault(); event.stopPropagation(); dismiss(true);
      }
    }}>
    <div className="message-delete-morph-face" role={face === "confirming" ? "group" : undefined} aria-label={face === "confirming" ? prompt : undefined}>
      {face === "idle" ? <button ref={trigger} type="button" className="message-delete-morph-trigger play-action-btn" disabled={disabled}
        title={prompt} aria-label={prompt} onClick={() => {
          askedAt.current = performance.now(); focusNext.current = true; setFace("confirming");
        }}><Trash2 size={14} aria-hidden="true" /></button>
        : face === "confirming" ? <>
          <button type="button" className="message-delete-morph-cancel" aria-label={cancelLabel} title={cancelLabel} onClick={() => dismiss(true)}><X size={15} aria-hidden="true" /></button>
          <button ref={answer} type="button" className="message-delete-morph-confirm" aria-label={deleteLabel} title={deleteLabel} onClick={() => void run()} onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}><Check size={15} aria-hidden="true" /></button>
        </>
        : face === "pending" ? <span className="message-delete-morph-status"><LoaderCircle size={15} className="message-delete-morph-spinner" aria-hidden="true" /></span>
        : face === "done" ? <span className="message-delete-morph-status"><Check size={15} aria-hidden="true" /></span>
        : <>
          <button type="button" className="message-delete-morph-cancel" aria-label={cancelLabel} title={cancelLabel} onClick={() => dismiss(true)}><X size={15} aria-hidden="true" /></button>
          <button ref={answer} type="button" className="message-delete-morph-confirm" aria-label={retryLabel} title={retryLabel} onClick={() => void run(true)}><RotateCcw size={15} aria-hidden="true" /></button>
        </>}
    </div>
    <span className="sr-only" aria-live="polite">{face === "confirming" ? `${prompt} ${warning}` : face === "pending" ? pendingLabel : face === "done" ? doneLabel : face === "error" ? errorLabel : ""}</span>
  </div>;
}
