import { useBuiltinChat } from "./builtin-chat-context";
import copyIcon from "./icons/copy.png";
import branchIcon from "./icons/branch.png";
import editIcon from "./icons/edit.png";
import regenerateIcon from "./icons/regenerate.png";
import revertIcon from "./icons/revert.png";
import { BookPlus, Check, FastForward, Send, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../src/components/ui/dialog";
import { HoldToConfirm } from "../../src/components/ui/hold-to-confirm";
import { useState, useRef, useEffect, useMemo, forwardRef } from "react";
import { makeChatT } from "./i18n";
import { MAX_USER_MESSAGE_CHARS } from "../../src/lib/composer-message-limit";
import { MessageDeleteMorph } from "./message-delete-morph";
import { SwipeControls } from "./swipe-controls";
import type { SandboxMessage } from "./types";

interface MessageActionsProps {
  message: SandboxMessage;
  isLastAssistant: boolean;
  isLastMessage: boolean;
  onEditStart: () => void;
}

export function MessageActions({
  message,
  isLastAssistant,
  isLastMessage,
  onEditStart,
}: MessageActionsProps) {
  const api = useBuiltinChat();
  const t = useMemo(() => makeChatT(api.language), [api.language]);
  const [copied, setCopied] = useState(false);
  const [confirmRevert, setConfirmRevert] = useState(false);
  const [branching, setBranching] = useState(false);
  const [generationAction, setGenerationAction] = useState<"regenerate" | "continue" | null>(null);
  const [directions, setDirections] = useState("");
  const directionsRef = useRef<HTMLTextAreaElement>(null);
  const directionsComposingRef = useRef(false);
  // Double-tap lock: api.isStreaming flips only after a host
  // round-trip, so an unguarded fast second tap = two generations, two charges.
  const [regenPending, setRegenPending] = useState(false);
  useEffect(() => {
    if (api.isStreaming) setRegenPending(false);
  }, [api.isStreaming]);
  useEffect(() => {
    if (!generationAction) return;
    directionsRef.current?.parentElement?.scrollIntoView({ block: "nearest" });
    if (window.matchMedia("(pointer: fine)").matches) directionsRef.current?.focus({ preventScroll: true });
  }, [generationAction]);
  const handleGeneration = () => {
    if (!generationAction || regenPending || api.isStreaming) return;
    setRegenPending(true);
    const note = directions.trim() || undefined;
    if (generationAction === "regenerate") api.regenerateMessage(message.id, note);
    else api.continueLastMessage(note);
    setGenerationAction(null);
    setDirections("");
    window.setTimeout(() => setRegenPending(false), 4000);
  };
  const pendingDelete = useRef(false);
  const [deleting, setDeleting] = useState(false);

  const handleCopy = () => {
    api.copyToClipboard(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    if (pendingDelete.current || api.isStreaming) throw new Error("Delete unavailable");
    pendingDelete.current = true;
    setDeleting(true);
    try {
      const ok = await api.deleteMessage(message.id);
      if (!ok) throw new Error(t("failedDelete"));
      api.showToast(t("deletedReceipt"), "info");
    } catch (error) {
      api.showToast(t("failedDelete"), "error");
      throw error;
    } finally {
      pendingDelete.current = false;
      setDeleting(false);
    }
  };

  const handleRevert = async () => {
    setConfirmRevert(false);
    try {
      await api.revertToMessage(message.id);
    } catch {
      api.showToast(t("failedRevert"), "error");
    }
  };

  const handleBranch = async () => {
    if (branching) return;
    setBranching(true);
    try {
      const newId = await api.branchFromMessage(message.id);
      if (newId) {
        api.navigate(`/app/chat/${newId}`);
      } else {
        api.showToast(t("failedBranch"), "error");
      }
    } catch {
      api.showToast(t("failedBranch"), "error");
    } finally {
      setBranching(false);
    }
  };

  return (
    <div className="classic-message-actions relative w-full">
      {confirmRevert && <Dialog open onOpenChange={open => { if (!open) setConfirmRevert(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("revertThisMessage")}</DialogTitle>
            <DialogDescription>{t("revertWarning")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="min-h-11 rounded-lg border border-border px-4" onClick={() => setConfirmRevert(false)}>{t("cancel")}</button>
            <HoldToConfirm language={api.language} intent="revert" className="min-h-11 rounded-lg bg-destructive px-4 text-destructive-foreground" onClick={handleRevert}>
              {t("confirmRevert")}
            </HoldToConfirm>
          </DialogFooter>
        </DialogContent>
      </Dialog>}

      <div className="classic-message-action-row flex flex-wrap items-center justify-start gap-0.5">
      {/* Primary actions */}
      <ActionBtn onClick={handleCopy} title={t("copy")}>
        {copied ? (
          <Check size={14} className="text-primary" />
        ) : (
          <ActionIcon src={copyIcon} />
        )}
      </ActionBtn>

      <ActionBtn onClick={handleBranch} title={t("branchFromHere")} disabled={branching}>
        <ActionIcon src={branchIcon} />
      </ActionBtn>

      <ActionBtn onClick={onEditStart} title={t("edit")}>
        <ActionIcon src={editIcon} />
      </ActionBtn>

      {message.role === "assistant" && isLastAssistant && (
        <ActionBtn
          onClick={() => setGenerationAction(generationAction === "regenerate" ? null : "regenerate")}
          title={t("regenerate")}
          disabled={regenPending || api.isStreaming}
          expanded={generationAction === "regenerate"}
        >
          <ActionIcon src={regenerateIcon} />
        </ActionBtn>
      )}
      {message.role === "assistant" && isLastAssistant && (
        <ActionBtn
          onClick={() => setGenerationAction(generationAction === "continue" ? null : "continue")}
          title={t("continue")}
          disabled={regenPending || api.isStreaming}
          expanded={generationAction === "continue"}
        >
          <FastForward size={14} aria-hidden="true" />
        </ActionBtn>
      )}
      {message.role === "assistant" && api.capabilities.canDirectPassages && message.content.trim()
        && !message.id.startsWith("__") && message.status !== "failed" && message.status !== "streaming" && (
        <button
          type="button" onClick={() => api.openDirectPassage(message.id)} disabled={api.isStreaming}
          aria-label={t("addStoryRule")} title={t("addStoryRule")}
          className="classic-rule-action play-action-btn hover-surface inline-flex min-h-7 items-center justify-center rounded px-2 text-xs font-medium text-primary disabled:opacity-40"
        >
          <BookPlus size={15} aria-hidden="true" />
          <span>{t("addStoryRule")}</span>
        </button>
      )}

      {/* Secondary/destructive actions */}
      {!isLastMessage && (
        <ActionBtn
          onClick={() => setConfirmRevert(true)}
          title={t("revertToHere")}
        >
          <ActionIcon src={revertIcon} />
        </ActionBtn>
      )}
      <div className="classic-message-action-end flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1">
        {message.role === "assistant" && <SwipeControls message={message} />}
        <MessageDeleteMorph
          disabled={deleting || api.isStreaming}
          prompt={t("deleteThisMessage")}
          warning={t("deleteWarning")}
          deleteLabel={t("confirmDelete")}
          cancelLabel={t("cancel")}
          pendingLabel={t("deletingMessage")}
          doneLabel={t("deletedReceipt")}
          errorLabel={t("failedDelete")}
          retryLabel={t("retryDelete")}
          onConfirm={handleDelete}
        />
      </div>
      </div>
      {generationAction && <div role="group" aria-label={t(generationAction)} className="classic-directions" onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); setGenerationAction(null); }
        if (event.target === directionsRef.current && event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.altKey && !directionsComposingRef.current && !event.nativeEvent.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          handleGeneration();
        }
      }}>
        <textarea ref={directionsRef} aria-label={t("directionsOptional")} placeholder={t("directionsOptional")}
          maxLength={MAX_USER_MESSAGE_CHARS} value={directions} onChange={event => setDirections(event.target.value)}
          onCompositionStart={() => { directionsComposingRef.current = true; }}
          onCompositionEnd={() => { directionsComposingRef.current = false; }} />
        <div className="classic-directions-actions">
          <span className="classic-directions-hint">{t("directionsShortcut")}</span>
          <button type="button" aria-label={t("cancel")} title={t("cancel")} onClick={() => setGenerationAction(null)}><X size={17} aria-hidden="true" /></button>
          <button type="button" data-generation-submit="" onClick={handleGeneration} aria-label={t(generationAction)} title={t(generationAction)} aria-keyshortcuts="Control+Enter Meta+Enter" disabled={regenPending || api.isStreaming}><Send size={15} aria-hidden="true" />{t(generationAction)}</button>
        </div>
      </div>}
    </div>
  );
}

function ActionIcon({ src }: { src: string }) {
  return <span aria-hidden="true" className="size-3.5 bg-current" style={{ mask: `url(${src}) center / contain no-repeat` }} />;
}

const ActionBtn = forwardRef<
  HTMLButtonElement,
  {
    children: React.ReactNode;
    onClick: () => void;
    title: string;
    className?: string;
    disabled?: boolean;
    expanded?: boolean;
  }
>(function ActionBtn({ children, onClick, title, className, disabled, expanded }, ref) {
  return (
    <button
      ref={ref}
      onClick={onClick}
      disabled={disabled}
      aria-label={title}
      aria-expanded={expanded}
      title={title}
      className={[
        // play-action-btn: globals.css bumps these to a 40px touch target
        // under @media (hover: none) — 28px icon boxes mis-tap constantly.
        "hover-surface play-action-btn flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/60 transition-colors hover:text-foreground",
        disabled ? "pointer-events-none opacity-40" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </button>
  );
});
