import { createPortal } from "react-dom";
import { StatsLauncher } from "./stats-launcher";
import { StoryMemoryLauncher } from "./story-memory-launcher";
import modelGlyph from "./model-selection.svg?raw";
import { displayPersonaText } from "../../src/lib/persona-profile";
import { renderChatChoiceInline } from "../../src/lib/chat-markdown";
import { readChatImages, pastedImageFiles, chatImageCopy } from "../../src/lib/chat-image-input";
import { PLAY_MODELS, type ChatImageInput } from "@yumina/shared";
import { useState, useRef, useCallback, useEffect, useMemo, type ReactNode } from "react";
import {
  Send,
  Square,
  Plus,
  X,
  RotateCcw,
  FastForward,
  Share2,
  GitBranch,
  BookOpen,
  ArrowUp,
  ListTree,
  Loader2,
  Check,
} from "lucide-react";
import {
  useYumina,
  COMPOSER_DRAFT_EVENT,
  type BranchContext,
  type BranchNode,
} from "../sandbox-context";
import { makeChatT } from "./i18n";
import { postToParentWindow, wrapMessage } from "../protocol";
import {
  clampComposerMessage,
  getComposerMessageLimitState,
  MAX_USER_MESSAGE_CHARS,
} from "../../src/lib/composer-message-limit";

// Older choices may arrive as plain action summaries without roleplay markup.
function formatPlayerChoice(choice: string) {
  if (/[*_`~\\<>［「『“"«\[]/u.test(choice)) return choice;
  const speech = /[?？]$/u.test(choice.trim());
  return speech ? `"${choice}"` : `*${choice}*`;
}

// How long to sit on keystrokes before mirroring the draft to the host. Long
// enough that a fast typist doesn't generate a postMessage per character, short
// enough that a reload arriving mid-sentence still finds the text.
const COMPOSER_DRAFT_SYNC_MS = 400;

const composerShortcuts = [
  { command: "Player name", text: "{{user}}", cursor: 8, description: "Insert the player’s name" },
  { command: "Model note", text: "((note: ))", cursor: 8, description: "Add a hidden model note" },
];

export function MessageInput() {
  const api = useYumina();
  const {
    isStreaming,
    pendingChoices,
    readOnly,
    sendMessage,
    stopGeneration,
    continueLastMessage,
    restartChat,
    clearPendingChoices,
    openModelPicker,
    openSessionManager,
    sharePlaythrough,
    messages,
    getBranchContext,
    branchFromMessage,
    navigate,
  } = api;
  const t = useMemo(() => makeChatT(api.language), [api.language]);
  const storyBlocked = api.storyProgress?.status === "ending-ready" || api.storyProgress?.status === "completed" || !!api.isCompletingEnding;
  const generationBlocked = isStreaming || !!api.modelFallback || storyBlocked;
  const canSendMessage = api.capabilities?.canSendMessage !== false
    && api.mode !== "guest-preview";

  const [content, setContent] = useState("");
  const [headerMount, setHeaderMount] = useState<HTMLElement | null>(null);
  const [choicesMount, setChoicesMount] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeaderMount(document.getElementById("classic-chat-tools"));
    setChoicesMount(document.getElementById("classic-chat-choices"));
  }, [api.sessionId, messages?.length]);
  const [images, setImages] = useState<ChatImageInput[]>([]);
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const [imageError, setImageError] = useState<string | null>(null);
  const [readingImages, setReadingImages] = useState(false);
  const readingRef = useRef(false);
  const lastImagesRef = useRef<ChatImageInput[]>([]);
  const [modelImages, setModelImages] = useState<Record<string, boolean | undefined>>({});
  const imageText = (key: string) => chatImageCopy(api.language, key);
  useEffect(() => {
    let active = true;
    setModelImages({});
    api.getModels().then(data => { if (active) setModelImages(Object.fromEntries(data.models.map(m => [m.id, m.supportsImages]))); }).catch(() => {});
    return () => { active = false; };
  }, [api.preferredProvider, api.selectedModel]);
  const candidates = api.mixMode && api.modelPool.length > 1 ? api.modelPool.map(m => m.modelId) : [api.selectedModel];
  const incompatibleImages = images.length > 0 && candidates.some(id =>
    (modelImages[id] ?? (api.preferredProvider === "official" ? PLAY_MODELS.find(m => m.id === id)?.supportsImages : undefined)) === false);
  const addImages = async (files: File[]) => {
    if (!files.length || readingRef.current) return;
    readingRef.current = true;
    setReadingImages(true);
    setImageError(null);
    try {
      const added = await readChatImages(files, imagesRef.current);
      setImages(current => [...current, ...added]);
    } catch (error) { setImageError(error instanceof Error ? error.message : "read"); }
    finally { readingRef.current = false; setReadingImages(false); }
  };
  const pickImage = async () => {
    if (readingRef.current) return;
    readingRef.current = true;
    setReadingImages(true);
    setImageError(null);
    try {
      const image = await api.pickChatImage();
      if (image) {
        // Keep the existing four-image and total-byte limits for library images.
        await readChatImages([], [...imagesRef.current, image]);
        setImages(current => [...current, image]);
      }
    } catch (error) { setImageError(error instanceof Error ? error.message : "read"); }
    finally { readingRef.current = false; setReadingImages(false); }
  };
  const messageLimitState = getComposerMessageLimitState(content);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [branchCtx, setBranchCtx] = useState<BranchContext | null>(null);
  const [branchLoading, setBranchLoading] = useState(false);
  const [branchError, setBranchError] = useState(false);
  const [branching, setBranching] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Tracks an in-flight IME composition so Enter commits the candidate instead
  // of sending. (The sandbox is bundled in isolation and can't import the app's
  // shared composer-submit hook, so the guard is inlined here.)
  const composingRef = useRef(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const branchRef = useRef<HTMLDivElement>(null);
  // Stash of the text we just sent, so a failed send can restore it to the
  // composer (creator feedback 2026-05-31: "don't swallow my message").
  const lastSentRef = useRef<string | null>(null);
  const prevErrorRef = useRef(api.error);

  // ── Click-outside handler for dropdowns ────────────────────────────
  useEffect(() => {
    if (!actionsOpen) return;
    const handler = (e: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setActionsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [actionsOpen]);

  // ── Branch panel: click-outside + Esc dismissal ────────────────────
  useEffect(() => {
    if (!branchOpen) return;
    const onDown = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBranchOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [branchOpen]);

  // ── Branch panel: (re)load context every time it opens ─────────────
  const loadBranchCtx = useCallback(async () => {
    setBranchLoading(true);
    setBranchError(false);
    try {
      setBranchCtx(await getBranchContext());
    } catch {
      setBranchError(true);
    } finally {
      setBranchLoading(false);
    }
  }, [getBranchContext]);

  useEffect(() => {
    if (branchOpen) void loadBranchCtx();
  }, [branchOpen, loadBranchCtx]);

  // ── Handlers ───────────────────────────────────────────────────────

  const handleSend = useCallback(() => {
    const trimmed = content.trim();
    if (readingImages || incompatibleImages) return;
    if (generationBlocked) return;
    if (!trimmed && !images.length) {
      if (messages?.length) continueLastMessage();
      return;
    }
    lastSentRef.current = trimmed;
    lastImagesRef.current = images;
    sendMessage(trimmed, images);
    setImages([]);
    setContent("");
    // Height resets itself: the CSS auto-grow wrapper shrinks to one line once
    // `content` is empty (no manual style write, so no forced reflow).
  }, [content, images, readingImages, incompatibleImages, generationBlocked, messages?.length, continueLastMessage, sendMessage]);

  const [composerFocused, setComposerFocused] = useState(false);
  const [caret, setCaret] = useState(-1);
  const [shortcutIndex, setShortcutIndex] = useState(0);
  const [dismissedDraft, setDismissedDraft] = useState<string | null>(null);
  const [paletteCaret, setPaletteCaret] = useState<number | null>(null);
  const prefix = caret >= 0 && dismissedDraft !== content
    ? /(?:\{\{[a-z]*|\(\([a-z]*)$/i.exec(content.slice(0, caret))?.[0] : undefined;
  const matches = prefix ? composerShortcuts.filter(item => item.text.startsWith(prefix.toLowerCase()))
    : caret >= 0 && paletteCaret === caret ? composerShortcuts : [];
  const activeShortcut = Math.min(shortcutIndex, matches.length - 1);
  function insertShortcut(item: typeof composerShortcuts[number], fromTouchBar = false) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const end = textarea.selectionEnd;
    const start = textarea.selectionStart - (fromTouchBar ? 0 : prefix?.length ?? 0);
    setPaletteCaret(null);
    const next = content.slice(0, start) + item.text + content.slice(end);
    if (next.length > MAX_USER_MESSAGE_CHARS) return;
    setContent(next);
    setDismissedDraft(next);
    const position = start + item.cursor;
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(position, position);
    });
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {

    // Never send while a pinyin/CJK candidate is being composed — Enter commits it.
    if (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.ctrlKey && !e.altKey && !e.metaKey && e.code === "Space") {
      e.preventDefault();
      const position = e.currentTarget.selectionStart;
      setCaret(position);
      setPaletteCaret(position);
      setDismissedDraft(null);
      setShortcutIndex(0);
      return;
    }
    if (matches.length && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setShortcutIndex((activeShortcut + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
        return;
      }
      if (e.key === "Escape") { e.preventDefault(); setPaletteCaret(null); setDismissedDraft(content); return; }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertShortcut(matches[activeShortcut]!);
        return;
      }
    }
    if (e.key !== "Enter") return;
    // Match Settings and the host composer: touch support alone also includes laptops.
    const isTouchPrimary = typeof window.matchMedia === "function"
      && window.matchMedia("(pointer: coarse)").matches;
    if (isTouchPrimary) return; // touch keyboards: Enter = newline, send via the button
    // Honor the user's Settings → "Press Enter to send" preference (mirrored
    // across the bridge — the iframe can't read the host ui store). Same
    // semantics as the host's useComposerSubmit:
    //   "enter"     → Enter sends, Shift+Enter newlines.
    //   "mod-enter" → Ctrl/⌘+Enter sends, plain Enter newlines.
    if (api.composerSendKey === "mod-enter") {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        handleSend();
      }
      return;
    }
    if (!e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleRestart = useCallback(async () => {
    setConfirmRestart(false);
    restartChat();
  }, [restartChat]);

  const handleContinue = useCallback(() => {
    if (generationBlocked) return;
    continueLastMessage();
    setActionsOpen(false);
  }, [generationBlocked, continueLastMessage]);


  const handleSharePlaythrough = useCallback(() => {
    setActionsOpen(false);
    sharePlaythrough?.();
  }, [sharePlaythrough]);

  // ── Branch handlers ────────────────────────────────────────────────
  const canBranchFromLatest = !isStreaming && (messages?.length ?? 0) > 0;

  const handleOpenBranch = useCallback(() => {
    setActionsOpen(false);
    setBranchOpen(true);
  }, []);

  const goToBranch = useCallback(
    (id: string) => {
      setBranchOpen(false);
      navigate(`/app/chat/${id}`);
    },
    [navigate]
  );

  const handleBranchFromLatest = useCallback(async () => {
    if (!canBranchFromLatest || branching) return;
    const list = messages ?? [];
    const latest = list[list.length - 1] as { id?: string } | undefined;
    const latestId = latest?.id;
    if (!latestId) return;
    setBranching(true);
    try {
      // branchFromMessage surfaces its own success/error toast in the host.
      const newId = await branchFromMessage(latestId);
      if (newId) {
        setBranchOpen(false);
        navigate(`/app/chat/${newId}`);
      }
    } finally {
      setBranching(false);
    }
  }, [canBranchFromLatest, branching, messages, branchFromMessage, navigate]);

  const handleOpenManager = useCallback(() => {
    setBranchOpen(false);
    openSessionManager();
  }, [openSessionManager]);

  const timeAgo = useCallback(
    (iso: string) => {
      const diff = Date.now() - new Date(iso).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return t("timeJustNow");
      if (mins < 60) return t("timeMinAgo", { n: mins });
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return t("timeHourAgo", { n: hrs });
      return t("timeDayAgo", { n: Math.floor(hrs / 24) });
    },
    [t]
  );

  // ── Mirror the draft to the host ───────────────────────────────────
  // The host refuses the post-deploy auto-reload while this is non-empty, and
  // persists it so a reload it couldn't avoid (manual F5, stale-chunk recovery)
  // doesn't cost the user a half-typed message. The sandbox can't store this
  // itself: it runs on an opaque origin where sessionStorage throws.
  // Debounced while typing, but flushed synchronously the moment the composer
  // empties (send / clear) so the reload guard unblocks without a stale tail.
  const draftMirrorPrimedRef = useRef(false);
  useEffect(() => {
    const report = (text: string) =>
      postToParentWindow(wrapMessage({ type: "composer-draft" as const, text }));

    // Skip the mount-time empty report. The host may be holding a saved draft
    // it hasn't pushed down yet, and reporting "" would delete it before the
    // restore ever lands.
    if (!draftMirrorPrimedRef.current) {
      draftMirrorPrimedRef.current = true;
      if (!content) return;
    }

    if (!content) {
      report("");
      return;
    }
    const id = window.setTimeout(() => report(content), COMPOSER_DRAFT_SYNC_MS);
    return () => window.clearTimeout(id);
  }, [content]);

  // ── External prefill (yumina.setComposerDraft, host draft restore) ──
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; focus?: boolean }>).detail;
      const text = detail?.text ?? "";
      setContent(clampComposerMessage(text));
      // Restoring a draft on load must not steal focus — that would pop the
      // mobile keyboard on every reload. Creator-driven prefill still focuses.
      if (detail?.focus === false) return;
      // Focus + move caret to end on the next frame so layout has settled
      // against the new value.
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        // preventScroll: programmatic focus must never scroll #sandbox-root
        // (the document scroller) — a missed clamp would strand the canvas
        // offset. The OS keyboard reveal still works via viewport resize.
        el.focus({ preventScroll: true });
        const end = el.value.length;
        try { el.setSelectionRange(end, end); } catch { /* noop */ }
      });
    };
    window.addEventListener(COMPOSER_DRAFT_EVENT, handler);
    return () => window.removeEventListener(COMPOSER_DRAFT_EVENT, handler);
  }, []);

  // ── Auto-resize ─────────────────────────────────────────────────────
  // Handled by CSS, not JS. The textarea sits in a `.play-composer-grow`
  // grid whose hidden ::after replica mirrors `content` and sizes the cell.
  // The old JS version set style.height + read scrollHeight on every [content]
  // change — a synchronous forced reflow per keystroke. On long sessions that
  // reflow re-laid-out every message row (after content-visibility paint-
  // skipping was removed in c7f83e05), which froze the tab while typing.

  // ── Preserve the user's message on a failed send ───────────────────
  // The composer clears optimistically on send. If the send then fails (the
  // model errored, the stream dropped, or it returned an empty reply), put the
  // text back so a long message never has to be retyped. Only refill an empty
  // composer so we never clobber something new the user has started typing.
  useEffect(() => {
    const prev = prevErrorRef.current;
    prevErrorRef.current = api.error;
    if (api.error && api.error !== prev && lastSentRef.current !== null) {
      const failed = lastSentRef.current;
      const failedImages = lastImagesRef.current;
      lastImagesRef.current = [];
      setImages(cur => cur.length ? cur : failedImages);
      lastSentRef.current = null;
      setContent((cur) => (cur.trim() ? cur : failed));
    }
  }, [api.error]);

  // Toast-only failures (NO_CREDITS, MODEL_NOT_ALLOWED, …) deliberately never
  // set `error`, so the effect above can't see them — the host bumps
  // sendFailureNonce for EVERY terminally-failed send instead (@burlingk lost a
  // long post to the plan-gate toast). Declared before the stash-drop effect so
  // that, when both fire in one commit, the restore consumes the stash first.
  const lastHandledNonceRef = useRef(api.sendFailureNonce);
  useEffect(() => {
    if (api.sendFailureNonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = api.sendFailureNonce;
    if (lastSentRef.current !== null) {
      const failed = lastSentRef.current;
      const failedImages = lastImagesRef.current;
      lastImagesRef.current = [];
      setImages(cur => cur.length ? cur : failedImages);
      lastSentRef.current = null;
      setContent((cur) => (cur.trim() ? cur : failed));
    }
  }, [api.sendFailureNonce]);

  // Drop the stash once a send completes cleanly (no error) so a later,
  // unrelated failure can't resurrect an old message. Delayed: isStreaming
  // (streaming channel) and error/sendFailureNonce (ui channel) arrive as
  // separate bridge messages, so "streaming ended, no error yet" is also the
  // first frame of every failure — dropping synchronously here raced the
  // failure signal and ate the stash before the restore effects could run.
  useEffect(() => {
    if (isStreaming || api.error) return;
    const t = window.setTimeout(() => { lastSentRef.current = null; lastImagesRef.current = []; }, 2000);
    return () => window.clearTimeout(t);
  }, [isStreaming, api.error]);

  if (readOnly || (!canSendMessage && !storyBlocked)) return null;

  const renderAt = (node: ReactNode, target: HTMLElement | null) => target ? createPortal(node, target) : node;
  const composerHint = api.modelFallback ? modelFallbackText(api.language, "waiting")
    : isStreaming ? t("generating") : pendingChoices.length ? t("choiceHint") : t("placeholder");

  return (
    <div className="play-composer-shell classic-composer shrink-0">
      <div className="play-composer-inner w-full min-w-0">
        {/* Choice buttons */}
        {pendingChoices.length > 0 && !content && !isStreaming && !storyBlocked && renderAt(
          <div className="play-choice-row mb-2 flex flex-wrap items-center gap-1.5">
            {pendingChoices.map((choice, i) => (
              <button
                key={i}
                onClick={() => { setContent(clampComposerMessage(displayPersonaText(formatPlayerChoice(choice), api.user?.name))); textareaRef.current?.focus(); }}
                className="play-choice-chip min-w-0 flex-1 whitespace-normal text-left rounded-full border border-border/50 bg-accent px-3 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-primary"
              >
                <span dangerouslySetInnerHTML={{ __html: renderChatChoiceInline(displayPersonaText(formatPlayerChoice(choice), api.user?.name)) }} />
              </button>
            ))}
            <button
              onClick={clearPendingChoices}
              className="play-choice-dismiss flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/30 transition-colors hover:text-muted-foreground/60"
              title={t("dismissChoices")}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        , choicesMount)}

        {/* Glass reply bar card.
            No `overflow-hidden`: the "+" actions menu opens upward (absolute
            bottom-full) and must escape the card bounds, or it gets clipped by
            the composer. The only child whose background reaches a rounded
            corner is the restart-confirm banner, which rounds its own top. */}
        <div className="play-composer-card glass rounded-2xl">
          {/* Restart confirmation banner */}
          {confirmRestart && (
            <div className="flex items-center justify-between rounded-t-2xl border-b border-border/50 bg-destructive/5 px-4 py-2">
              <span className="text-xs text-foreground/70">
                {t("restartBanner")}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleRestart}
                  className="rounded-md bg-destructive/15 px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/25"
                >
                  {t("restart")}
                </button>
                <button
                  onClick={() => setConfirmRestart(false)}
                  className="rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted"
                >
                  {t("cancel")}
                </button>
              </div>
            </div>
          )}

          {images.length > 0 && <div className="flex flex-wrap gap-2 px-4 pt-3">
            {images.map((image, index) => <div key={index} className="relative">
              <img src={`data:${image.mimeType};base64,${image.data}`} alt={image.name} className="h-16 w-16 rounded-lg border border-border object-cover" />
              <button type="button" aria-label={imageText("remove")} onClick={() => setImages(cur => cur.filter((_, i) => i !== index))}
                className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-popover text-foreground shadow"><X className="h-3 w-3" /></button>
            </div>)}
          </div>}
          {(imageError || incompatibleImages) && <div role="status" className="px-4 pt-2 text-xs text-muted-foreground">
            {imageText(imageError ?? "unsupported")}
            {incompatibleImages && <button type="button" onClick={openModelPicker} className="ml-2 text-primary underline">{imageText("choose")}</button>}
          </div>}
          {composerFocused && !matches.length && <div className="classic-touch-shortcuts" role="group" aria-label="Writing shortcuts">
            {composerShortcuts.map(item => <button key={item.command} type="button"
              onPointerDown={event => event.preventDefault()} onClick={() => insertShortcut(item, true)}>
              <span aria-hidden="true">{item.command === "Player name" ? "@" : "✎"}</span>
              {item.command === "Player name" ? api.user?.name || "Player name" : "Model note"}
            </button>)}
          </div>}
          {matches.length > 0 && <div className="classic-shortcuts" id="classic-composer-shortcuts" role="listbox" aria-label="Writing shortcuts">
            {matches.map((item, index) => <button key={item.command} type="button" role="option" tabIndex={-1}
              id={`classic-shortcut-${index}`} aria-selected={activeShortcut === index}
              onMouseDown={event => event.preventDefault()} onClick={() => insertShortcut(item)}>
              <strong>{item.command}</strong><span>{item.description}</span><code>{item.text}</code>
            </button>)}
          </div>}
          {/* Textarea — full width. The wrapper grows to a hidden text replica
              (data-replicated-value) so the textarea auto-sizes via CSS only —
              no per-keystroke scrollHeight read / forced reflow. Padding, font
              size and wrapping are set on both textarea and replica in CSS
              (.play-composer-grow) so they measure identically. */}
          <div className="play-composer-grow" data-replicated-value={content || composerHint}>
            <textarea
              ref={textareaRef}
              value={content}
              maxLength={MAX_USER_MESSAGE_CHARS}
              aria-autocomplete="list"
              aria-controls={matches.length ? "classic-composer-shortcuts" : undefined}
              aria-activedescendant={matches.length ? `classic-shortcut-${activeShortcut}` : undefined}
              aria-keyshortcuts="Control+Space"
              onFocus={() => setComposerFocused(true)}
              onBlur={() => { setComposerFocused(false); setPaletteCaret(null); setCaret(-1); }}
              onSelect={e => setCaret(e.currentTarget.selectionStart === e.currentTarget.selectionEnd ? e.currentTarget.selectionStart : -1)}
              onChange={e => { setPaletteCaret(null); setContent(clampComposerMessage(e.target.value)); setCaret(e.target.selectionStart); setShortcutIndex(0); setDismissedDraft(null); }}
              onKeyDown={handleKeyDown}
              onPaste={e => {
                const files = pastedImageFiles(e.clipboardData.items);
                if (!files.length) return;
                e.preventDefault();
                void addImages(files);
              }}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={() => { composingRef.current = false; }}
              placeholder={composerHint}
              // NOT disabled while streaming: disabling forcibly blurs the
              // textarea, which slams the phone keyboard shut on every send
              // (and each close/open cycle is a viewport resize — the exact
              // churn behind the stale-canvas bugs). Typing ahead is fine;
              // handleSend/Enter are already guarded by isStreaming, and the
              // send button becomes Stop during generation.
              rows={1}
              className={`play-composer-textarea block w-full resize-none bg-transparent text-foreground placeholder:text-muted-foreground/75 focus:outline-none ${isStreaming ? "opacity-60" : ""}`}
            />
          </div>

          {/* Bottom row: + button (left) | send (right) */}
          <div className="play-composer-toolbar px-3 pb-2.5">
            {/* Left: actions menu + model trigger */}
            <div className="play-composer-actions flex items-center gap-1">
              {renderAt(<div ref={actionsRef} className="relative">
                <button
                  onClick={() => setActionsOpen((v) => !v)}
                  className="play-composer-icon-button hover-surface rounded-lg text-foreground/70 hover:text-foreground transition-colors"
                  title="Story tools" aria-label="Story tools" aria-expanded={actionsOpen}
                >
                  <span aria-hidden="true">•••</span>
                </button>
                <div hidden={!actionsOpen} className="classic-menu" onClick={e => { if ((e.target as Element).closest("button")) setActionsOpen(false); }} onKeyDown={e => {
                  if (e.key === "Escape") { setActionsOpen(false); actionsRef.current?.querySelector("button")?.focus(); }
                }}>
                  <button type="button" onClick={() => api.openCardOverview()}><BookOpen size={18} className="text-primary" aria-hidden="true" />Overview</button>
                  <StatsLauncher /><StoryMemoryLauncher />
                  <button type="button" onClick={handleOpenBranch}><GitBranch size={18} className="text-primary" aria-hidden="true" />{t("branches")}</button>
                  <button onClick={() => {setActionsOpen(false);api.openStateGuardSettings();}}><i aria-hidden="true" className="story-tool-icon icon-guard" />State Update Guard</button>
                  <button onClick={() => {setActionsOpen(false);api.toggleImmersive();}}><i aria-hidden="true" className="story-tool-icon icon-fullscreen" />{api.isImmersive ? "Exit fullscreen" : "Enter fullscreen"}</button>
                  <button type="button" disabled={api.isStreaming || !messages?.length} onClick={() => document.dispatchEvent(new Event("classic-select-messages"))}><i aria-hidden="true" className="story-tool-icon icon-bulk-delete" />Bulk delete</button>
                  <button onClick={() => api.navigate("/app/library")}><i aria-hidden="true" className="story-tool-icon icon-exit" />Exit to main menu</button>
                  </div>
              {branchOpen && (
                <div ref={branchRef} className="relative">
                  <div
                    role="dialog"
                    aria-label={t("branches")}
                    className="absolute top-full right-0 z-50 mb-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-md"
                  >
                    <div className="max-h-[60vh] overflow-y-auto">
                      {branchLoading && !branchCtx && (
                        <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground/60">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {t("branchLoading")}
                        </div>
                      )}

                      {branchError && !branchLoading && (
                        <div className="p-4 text-xs text-destructive/80">{t("branchFailed")}</div>
                      )}

                      {branchCtx && !branchError && (
                        <>
                          <BranchSection label={t("branchCurrent")}>
                            <BranchRow node={branchCtx.current} isCurrent t={t} timeAgo={timeAgo} />
                          </BranchSection>

                          {branchCtx.parent && (
                            <BranchSection label={t("branchParent")}>
                              <BranchRow
                                node={branchCtx.parent}
                                onSelect={() => goToBranch(branchCtx.parent!.id)}
                                leadingIcon={<ArrowUp className="h-3 w-3" />}
                                t={t}
                                timeAgo={timeAgo}
                              />
                            </BranchSection>
                          )}

                          {branchCtx.siblings.length > 0 && (
                            <BranchSection label={`${t("branchSiblings")} (${branchCtx.siblings.length})`}>
                              {branchCtx.siblings.map((s) => (
                                <BranchRow key={s.id} node={s} onSelect={() => goToBranch(s.id)} t={t} timeAgo={timeAgo} />
                              ))}
                            </BranchSection>
                          )}

                          {branchCtx.children.length > 0 && (
                            <BranchSection label={`${t("branchChildren")} (${branchCtx.children.length})`}>
                              {branchCtx.children.map((c) => (
                                <BranchRow key={c.id} node={c} onSelect={() => goToBranch(c.id)} t={t} timeAgo={timeAgo} />
                              ))}
                            </BranchSection>
                          )}

                          {!branchCtx.parent &&
                            branchCtx.siblings.length === 0 &&
                            branchCtx.children.length === 0 && (
                              <p className="px-4 py-3 text-[11px] text-muted-foreground/50">{t("branchEmpty")}</p>
                            )}
                        </>
                      )}
                    </div>

                    <div className="border-t border-border p-1.5">
                      <button
                        type="button"
                        onClick={() => void handleBranchFromLatest()}
                        disabled={!canBranchFromLatest || branching}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                      >
                        {branching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 text-primary" />
                        )}
                        {t("branchFromLatest")}
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenManager}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <ListTree className="h-3.5 w-3.5" />
                        {t("openManager")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              </div>, headerMount)}

              <button type="button" onClick={() => void pickImage()} disabled={readingImages}
                className="play-composer-icon-button hover-surface rounded-lg text-foreground/70 transition-colors hover:text-foreground disabled:opacity-40"
                aria-label={imageText("add")} title={imageText("add")}>
                {readingImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              </button>



            </div>

            {/* Right: send/stop */}
            <div className="play-composer-send-row flex shrink-0 items-center gap-2">
              <button className="classic-model" title="Browse models" aria-label="Browse models" onClick={openModelPicker}><span aria-hidden="true" dangerouslySetInnerHTML={{__html:modelGlyph}} /></button>
              {messageLimitState !== "hidden" && (
                <span
                  aria-live="polite"
                  className={`tabular-nums text-[11px] ${
                    messageLimitState === "limit"
                      ? "font-medium text-destructive"
                      : "text-muted-foreground/60"
                  }`}
                >
                  {content.length.toLocaleString()} / {MAX_USER_MESSAGE_CHARS.toLocaleString()}
                </span>
              )}
              {isStreaming ? (
                <button
                  onClick={stopGeneration}
                  className="play-composer-stop hover-surface-strong flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground"
                  title={t("stopGeneration")}
                >
                  <Square className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={(!content.trim() && !images.length && !messages?.length) || generationBlocked || readingImages || incompatibleImages}
                  className="play-composer-send flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:pointer-events-none disabled:opacity-20"
                  title={t(!content.trim() && !images.length ? "continue" : "sendMessage")}
                  aria-label={t(!content.trim() && !images.length ? "continue" : "sendMessage")}
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

// Branch panel i18n lives in ./i18n (sandbox has no react-i18next).
type ChatT = ReturnType<typeof makeChatT>;

function BranchSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b border-border/60 last:border-b-0">
      <div className="px-3 pt-2.5 pb-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        {label}
      </div>
      <div className="px-1 pb-1.5">{children}</div>
    </div>
  );
}

function BranchRow({
  node,
  isCurrent,
  onSelect,
  leadingIcon,
  t,
  timeAgo,
}: {
  node: BranchNode;
  isCurrent?: boolean;
  onSelect?: () => void;
  leadingIcon?: ReactNode;
  t: ChatT;
  timeAgo: (iso: string) => string;
}) {
  const displayName = node.name || t("untitledBranch");
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={isCurrent}
      className={`group flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors ${
        isCurrent ? "bg-primary/10 cursor-default" : "hover:bg-accent"
      }`}
    >
      {leadingIcon && <span className="shrink-0 text-muted-foreground/60">{leadingIcon}</span>}
      {isCurrent && <Check className="h-3 w-3 shrink-0 text-primary" />}
      <div className="min-w-0 flex-1">
        <div className={`truncate text-[12px] ${isCurrent ? "text-foreground" : "text-foreground/90"}`}>
          {displayName}
        </div>
        <div className="truncate text-[10px] text-muted-foreground/50">
          {node.messageCount} {t("msgs")} · {timeAgo(node.updatedAt)}
        </div>
      </div>
    </button>
  );
}
import { modelFallbackText } from "@yumina/shared";
