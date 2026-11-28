/**
 * Sandbox-side message bubble component.
 *
 * Ported from packages/app/src/features/chat/message-bubble.tsx with:
 * - Private built-in chat reads instead of the full streaming SDK context
 * - renderMessage/renderMarkdown from local sandbox markdown module
 * - SandboxMessage type instead of store Message type
 * - No CustomComponentRenderer — accepts a pre-compiled rendererComponent prop
 * - No i18next — inline English strings
 * - No toast() — uses api.showToast()
 * - cn() inlined (clsx + tailwind-merge)
 */

import React, { useMemo } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { extractResponseChoices, stripAngleVariableDirectives, stripGameStateDump, stripStateReceipts, stripVariableUpdateTags } from "@yumina/engine";
import { useBuiltinChat } from "./builtin-chat-context";
import { renderMessage, renderMarkdown } from "./markdown";
import { displayPersonaText } from "../../src/lib/persona-profile";
import { restoreChatMarkdownIndentation } from "../../src/lib/chat-markdown-indentation";
import { withoutModelNotes } from "./model-notes";
import { PassageEditor } from "./passage-editor";
import { MessageRendererBoundary } from "./message-renderer-boundary";
import { ChatPortrait } from "./chat-portrait";
import {
  isContentBlockedError,
  makeChatT,
  parseFailureCode,
  FALLBACK_MODEL_ID,
} from "./i18n";
import type { SandboxMessage } from "./types";
import { resolveSpeaker, splitSpeakerSections, stripLeadingSpeakerTag, isPartialLeadingSpeakerTag } from "./speaker";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function trimFixed(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.?0+$/, "");
}

// ── Strip directives (inlined from @/lib/strip-directives) ─────────
// Strips state-change directives from streaming text so they never show.

const DIR_STANDARD =
  /\[([\w\p{L}\p{N}.$-]+):\s*(set|add|subtract|multiply|toggle|append|\+|-|\*)?\s*("(?:[^"\\]|\\.)*"|[\w\p{L}\p{N}.$-]+)?\]/gu;
const DIR_VAR_WRAPPER =
  /\[\s*var:\s*[\w\p{L}\p{N}.$-]+\s+(?:set|add|subtract|multiply|append|toggle|\+|-|\*)\s*(?:"(?:[^"\\]|\\.)*"|[^\]"]+)?\s*\]/giu;
const DIR_AUDIO =
  /\[audio:\s*([\w\p{L}\p{N}-]+)\s+(play|stop|crossfade|volume)(?:\s+([\d.]+))?(?:\s+chain:([\w\p{L}\p{N}-]+))?\]/gu;
const DIR_JSON =
  /\[([\w\p{L}\p{N}.$-]+):\s*(set|merge|push|delete)\s+(\{[\s\S]*?\}|\[[\s\S]*?\])\]/gu;
const DIR_UPDATE_VAR = /<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi;
const DIR_STRUCTURAL_XML =
  /^\s*<\/?(maintext|option|sum|Analysis|UpdateVariable|JSONPatch|status_current_variable)\s*>\s*$/gim;
const DIR_TRAILING = /\[[\w\p{L}\p{N}.$-]+:[^\]]*$/u;

function stripDirectives(text: string, declaredVariables: readonly string[]): string {
  return stripVariableUpdateTags(stripAngleVariableDirectives(text, declaredVariables, true))
    .replace(DIR_UPDATE_VAR, "")
    .replace(DIR_AUDIO, "")
    .replace(DIR_JSON, "")
    .replace(DIR_VAR_WRAPPER, "")
    .replace(DIR_STANDARD, "")
    .replace(DIR_STRUCTURAL_XML, "")
    .replace(DIR_TRAILING, "");
}

// ── Props ──────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: SandboxMessage;
  isStreaming?: boolean;
  streamingContent?: string;
  streamingReasoning?: string;
  dimmed?: boolean;
  children?: React.ReactNode; // actions slot
  swipeControls?: React.ReactNode;
  rendererComponent?: React.ComponentType<Record<string, unknown>> | null;
  variables?: Record<string, unknown>;
  messageIndex?: number;
  showRoleLabel?: boolean;
  /** Retry only makes sense for the trailing turn — `continueLastMessage`
   *  generates a reply for the newest message, not an arbitrary one. */
  isLastMessage?: boolean;
  /** Fingerprint of everything the `children`/`swipeControls` slots depend on
   *  (isLast flags, swipe count, status). The memo comparator can't see into
   *  those element trees, so without this a bubble that stops being the last
   *  message would keep its stale action row (ghost regenerate button). */
  actionsKey?: string;
  // Inline edit
  isEditing?: boolean;
  isSavingEdit?: boolean;
  editContent?: string;
  onEditContentChange?: (content: string) => void;
  onSaveEdit?: () => void;
  onCancelEdit?: () => void;
}

// ── Component ──────────────────────────────────────────────────────

const MessageBubbleInner: React.FC<MessageBubbleProps> = function MessageBubbleInner({
  message,
  isStreaming,
  streamingContent,
  streamingReasoning,
  dimmed,
  children,
  swipeControls,
  rendererComponent: RendererComp,
  variables,
  messageIndex,
  showRoleLabel = true,
  isLastMessage,
  isEditing,
  isSavingEdit,
  editContent,
  onEditContentChange,
  onSaveEdit,
  onCancelEdit,
}: MessageBubbleProps) {
  const api = useBuiltinChat();
  const t = useMemo(() => makeChatT(api.language), [api.language]);
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const activeSwipeIdx = message.activeSwipeIndex ?? 0;
  const activeSwipe = message.swipes?.[activeSwipeIdx];
  const storyText = withoutModelNotes(isStreaming ? streamingContent ?? "" : message.content, isStreaming);
  const rawContent = isUser || isSystem ? storyText
    : stripStateReceipts(stripGameStateDump(extractResponseChoices(storyText).text));
  // The leading speaker tag is stripped server-side for stored content, but
  // a live stream is raw — peel it before the generic directive strip (which
  // cannot match a multi-word name).
  // While the tag itself is still arriving (`[spea`) show nothing yet: the
  // label would otherwise flash "Narrator" for a token before the face lands.
  const holdingSpeakerTag = isStreaming && isPartialLeadingSpeakerTag(rawContent);
  const declaredVariableIds = Object.keys(variables ?? api.variables ?? {});
  const visibleContent = displayPersonaText(isStreaming
    ? holdingSpeakerTag ? "" : stripDirectives(stripLeadingSpeakerTag(rawContent), declaredVariableIds)
    : isUser || isSystem ? rawContent : stripAngleVariableDirectives(stripVariableUpdateTags(rawContent.replace(DIR_VAR_WRAPPER, "")), declaredVariableIds), api.user?.name);
  const displayContent = useMemo(() => isStreaming || isUser || isSystem ? visibleContent
    : restoreChatMarkdownIndentation(visibleContent, displayPersonaText(activeSwipe?.rawContent ?? message.content, api.user?.name)),
  [visibleContent, activeSwipe?.rawContent, message.content, api.user?.name, isStreaming, isUser, isSystem]);

  // A failed turn is recorded on the USER row, not as a synthetic assistant
  // row (see server/src/lib/turn-failure.ts for why). Before 2026-07-30 this
  // only checked assistant rows, and since nothing ever wrote `failed` the
  // whole branch was dead code — which is exactly how failures became silent.
  const generationFailed = !isSystem && message.status === "failed" && api.modelFallback?.userMessageId !== message.id;
  const failure = useMemo(
    () => parseFailureCode(message.errorMessage),
    [message.errorMessage],
  );
  const failureText = useMemo(() => {
    switch (failure.code) {
      case "FREE_POOL_EXHAUSTED": return t("freePoolExhausted");
      case "INTERRUPTED":         return t("turnInterrupted");
      case "UPSTREAM_UNAVAILABLE": return t("upstreamBusy");
      case "MODEL_FALLBACK_REQUIRED": return t("upstreamBusy");
      case "CONTENT_FILTER":      return t("contentBlocked");
      default:
        return isContentBlockedError(failure.text)
          ? t("contentBlocked")
          : failure.text || t("generationFailed");
    }
  }, [failure, t]);
  // Retrying only reaches the server for the trailing turn, and firing it
  // mid-stream would stack a second generation on the same message.
  const canRetryTurn = generationFailed && !!isLastMessage && !api.isStreaming && !api.modelFallback;

  const creditCost =
    typeof activeSwipe?.creditCost === "number"
      ? activeSwipe.creditCost
      : typeof message.creditCost === "number"
        ? message.creditCost
        : null;
  const creditBalanceAfter =
    typeof activeSwipe?.creditBalanceAfter === "number"
      ? activeSwipe.creditBalanceAfter
      : typeof message.creditBalanceAfter === "number"
        ? message.creditBalanceAfter
        : null;

  // User label
  const userLabel = api.user?.name || "Player";

  // Which character's face goes above this bubble. Reads the world's entries
  // straight from the sandbox API (pushed by the host with portraits already
  // resolved to URLs) so message rows never have to carry it.
  // Stored replies keep the tag only in the swipe's rawContent (cleanText has
  // it stripped), so the resolver reads raw: live stream while streaming,
  // else the active swipe's raw output, else the content itself (greeting,
  // pre-2026-09 history) where only the prose heuristics apply.
  const speakerSource = isStreaming ? storyText : withoutModelNotes(activeSwipe?.rawContent ?? message.content);
  const speaker = useMemo(
    () => (isUser || isSystem ? null : resolveSpeaker(api.entries, speakerSource)),
    [api.entries, isUser, isSystem, speakerSource],
  );
  const sections = useMemo(
    () => (isUser || isSystem ? [] : splitSpeakerSections([...(api.entries || []), ...["{{user}}", "You", "Player", api.user?.name].filter((name): name is string => !!name && !(api.entries || []).some(e => e.name === name && e.role === "character")).map(name => ({ name, role: "character", player: true, playerName: api.user?.name ? `${api.user.name} (You)` : "You", portrait: api.user?.avatar || null }))], displayContent, speakerSource, { streaming: isStreaming })),
    [api.entries, api.user, displayContent, isUser, isSystem, speakerSource, isStreaming],
  );
  const playerThoughtSections = useMemo(() => {
    if (!isUser || !displayContent.includes("`")) return null;
    const parts = splitSpeakerSections([], displayContent);
    return parts.some(part => part.thinking) ? parts : null;
  }, [isUser, displayContent]);
  const useSpeakerSections = !isUser && !RendererComp && !isEditing;

  // Handle choice button clicks
  const handleClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest("[data-yumina-choice]");
    if (el) {
      const text = el.getAttribute("data-yumina-choice");
      if (!text) return;
      api.sendMessage(text);
    }
  };

  // ── System messages ──────────────────────────────────────────────

  if (isSystem) {
    return (
      <div
        className={cn(
          "play-system-message text-center text-xs italic text-muted-foreground/50",
          dimmed && "text-xs opacity-50",
        )}
      >
        {displayContent}
      </div>
    );
  }

  // ── Thinking section ─────────────────────────────────────────────

  const rawThinking = isStreaming
    ? streamingReasoning
    : message.swipes?.[activeSwipeIdx]?.reasoningContent;
  const thinkingContent = rawThinking ? displayPersonaText(rawThinking, api.user?.name) : rawThinking;
  const showThinking = !isUser && !isSystem && !!thinkingContent;

  // ── Metadata ─────────────────────────────────────────────────────

  const hasMetadata = !isStreaming && !isUser && message.generationTimeMs;
  const metadataTitle = [
    creditCost != null
      ? `${trimFixed(creditCost, 3)} mush${creditBalanceAfter != null ? ` · balance ${Math.floor(creditBalanceAfter).toLocaleString()} mush` : ""}`
      : null,
  ].filter(Boolean).join(" · ") || undefined;

  // ── Render ───────────────────────────────────────────────────────

  return (
    <div
      className={cn(
        "play-message-block group relative",
        isUser && "play-message-block--user",
        dimmed && "opacity-50",
      )}
    >
      <div className={cn("w-full min-w-0", isUser && "play-user-message-shell")}>
        {/* Name label — a character portrait + name when the world says who is
            speaking, otherwise the plain role label on role changes. */}
        {!useSpeakerSections && (speaker ? (
          <div className="play-message-speaker mb-1.5 flex items-center gap-2">
            {speaker.portrait && (
              <ChatPortrait src={speaker.portrait} name={speaker.name}
                imageClassName="h-8 w-8 rounded-full border border-border object-cover" />
            )}
            <p className="play-message-role text-xs font-medium text-primary/70">
              {speaker.name}
            </p>
          </div>
        ) : (
          showRoleLabel && !holdingSpeakerTag && (isUser ? (
            <div className="play-user-speaker play-message-speaker mb-1.5">
              <p className="play-message-role mb-1 text-xs font-medium text-emerald-300/60">{userLabel}</p>
              {api.user?.avatar ? (
                <ChatPortrait src={api.user.avatar} name={userLabel} className="play-user-speaker-avatar"
                  imageClassName="h-8 w-8 rounded-full border border-border object-cover" />
              ) : <svg className="play-user-speaker-avatar classic-npc-icon" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="10" r="5" fill="currentColor"/><path d="M6 26a10 10 0 0 1 20 0Z" fill="currentColor"/></svg>}
            </div>
          ) : (
            <p
              className={cn(
                "play-message-role mb-1 text-xs font-medium",
                "text-primary/70",
              )}
            >
              {t("narrator")}
            </p>
          ))
        ))}

        {/* Attachment thumbnails */}
        {message.attachments && message.attachments.length > 0 && (
          <div className={cn("mb-2 flex flex-wrap gap-2", isUser && "justify-end")}>
            {message.attachments.map((att, i) => (
              <img
                key={i}
                src={att.url}
                alt={att.name}
                className="h-20 w-20 rounded-lg border border-border object-cover"
              />
            ))}
          </div>
        )}

        {/* Thinking/reasoning collapsible section */}
        {showThinking && (
          <details className="classic-work">
            <summary>
              <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M8 3c-2-3-5-1-5 1-2 0-2 3-1 4-2 2 0 5 2 5 0 2 4 2 4-1V3Zm0 0c2-3 5-1 5 1 2 0 2 3 1 4 2 2 0 5-2 5 0 2-4 2-4-1M4 6l2 1m6-1-2 1"/></svg>
              <span>{t("thinking")}</span>
            </summary>
            <div className="classic-work-detail">{thinkingContent}</div>
          </details>
        )}

        {/* Message content — inline edit or rendered HTML */}
        <div
          className={cn(
            "play-message-content text-sm leading-relaxed text-foreground",
            isUser && "play-user-message-content",
            dimmed && "text-xs",
          )}
        >
          {isEditing ? (
            <div onKeyDown={event => {
              if (!(event.target as Element).closest("textarea") || event.nativeEvent.isComposing || event.keyCode === 229 || isSavingEdit) return;
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onSaveEdit?.(); }
              if (event.key === "Escape") { event.preventDefault(); onCancelEdit?.(); }
            }}>
              <PassageEditor source={editContent ?? ""} userMessage={isUser} player={api.user?.name} disabled={isSavingEdit} onChange={onEditContentChange} />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  onClick={onCancelEdit}
                  disabled={isSavingEdit}
                  className="hover-surface flex h-7 items-center gap-1.5 rounded-md px-3 text-xs text-muted-foreground disabled:pointer-events-none disabled:opacity-40 [@media(hover:none)]:min-h-10"
                >
                  {/* X icon (inline SVG to avoid lucide-react dependency) */}
                  <svg
                    className="h-3 w-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>{" "}
                  Cancel
                  <kbd className="ml-1 text-[10px] text-muted-foreground/40">
                    Esc
                  </kbd>
                </button>
                <button
                  onClick={onSaveEdit}
                  disabled={isSavingEdit}
                  className="flex h-7 items-center gap-1.5 rounded-md bg-primary/15 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/25 active:bg-primary/25 disabled:pointer-events-none disabled:opacity-60 [@media(hover:none)]:min-h-10"
                >
                  {/* Check icon (inline SVG) */}
                  <svg
                    className="h-3 w-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>{" "}
                  {isSavingEdit ? "Saving..." : "Save"}
                  <kbd className="ml-1 text-[10px] text-primary/40">
                    Ctrl+Enter
                  </kbd>
                </button>
              </div>
            </div>
          ) : RendererComp ? (
            <div className="play-custom-component-shell" onClick={handleClick}>
              <MessageRendererBoundary
                resetKeys={[
                  RendererComp,
                  displayContent,
                  !!isStreaming,
                  activeSwipeIdx,
                  message.stateSnapshot,
                  variables,
                ]}
                fallback={(
                  <div
                    dangerouslySetInnerHTML={{
                      __html: renderMessage(displayContent),
                    }}
                  />
                )}
                onError={(error) => {
                  console.warn(
                    "[AtelierStories] Custom message renderer failed; using the default message renderer.",
                    error,
                  );
                }}
              >
                <RendererComp
                  content={displayContent}
                  rawContent={rawContent}
                  stateSnapshot={message.stateSnapshot ?? null}
                  role={message.role}
                  messageIndex={messageIndex}
                  renderMarkdown={renderMarkdown}
                  isStreaming={!!isStreaming}
                  variables={variables ?? {}}
                />
              </MessageRendererBoundary>
            </div>
          ) : useSpeakerSections ? (
            <div onClick={handleClick}>
              {sections.map((section, index) => (
                <div
                  key={index}
                  className="play-message-section mb-4 last:mb-0"
                  data-speaker={section.speaker?.name ?? (section.thinking ? "thinking" : "narrator")}
                  data-emotion={section.emotion}
                  data-scene={section.scene}
                >
                  {section.speaker ? (
                    <div className="play-message-speaker mb-1.5 flex items-center gap-2">
                      {section.speaker.portrait ? (
                        <ChatPortrait src={section.speaker.portrait} name={section.speaker.name}
                          imageClassName="h-8 w-8 rounded-full border border-border object-cover" />
                      ) : <svg className="classic-npc-icon" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="10" r="5" fill="currentColor"/><path d="M6 26a10 10 0 0 1 20 0Z" fill="currentColor"/></svg>}
                      <p className="play-message-role text-xs font-medium text-primary/70">
                        {section.speaker.name}
                      </p>
                    </div>
                  ) : (
                    <p className="play-message-role mb-1 text-xs font-medium text-primary/70">
                      {t(section.thinking ? "thinking" : "narrator")}
                    </p>
                  )}
                  {section.thinking ? <em>{section.content.trim()}</em> : <div dangerouslySetInnerHTML={{
                    // Section spacing replaces the original paragraph gap;
                    // keep indentation inside the actual prose/code intact.
                    __html: renderMessage(section.content.replace(/^(?:[\t ]*\r?\n)+/, "")),
                  }} />}
                </div>
              ))}
            </div>
          ) : playerThoughtSections ? (
            <div onClick={handleClick}>
              {playerThoughtSections.map((section, index) => section.thinking ? (
                <div key={index} data-speaker="thinking">
                  <p className="play-message-role text-xs font-medium text-primary/70">{t("thinking")}</p>
                  <em>{section.content.trim()}</em>
                </div>
              ) : <div key={index} dangerouslySetInnerHTML={{ __html: renderMessage(section.text) }} />)}
            </div>
          ) : (
            <div
              onClick={handleClick}
              dangerouslySetInnerHTML={{
                __html: renderMessage(displayContent),
              }}
            />
          )}
          {isStreaming && (
            <span className="streaming-cursor ml-0.5 inline-block text-primary">
              &#x258E;
            </span>
          )}
        </div>

        {!isUser && !isStreaming && !isEditing && !!message.statReceipts?.length && <aside aria-label="Stat updates" className="classic-receipts">
          {message.statReceipts.map((change,index) => <div key={index}><b>{change.label}</b><span>
            {typeof change.before === "number" && typeof change.after === "number" && <strong data-direction={change.after > change.before ? "increase" : change.after < change.before ? "decrease" : undefined}>{change.after > change.before ? "+" : ""}{(change.after-change.before).toLocaleString()}</strong>}
            <small>{typeof change.before === "number" ? change.before.toLocaleString() : String(change.before)} → {typeof change.after === "number" ? change.after.toLocaleString() : String(change.after)}</small></span></div>)}
        </aside>}
        {generationFailed && (
          <div className="play-turn-error mt-2 w-full min-w-0 self-stretch rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <div className="play-turn-error__text">{failureText}</div>
            {(canRetryTurn || failure.code === "FREE_POOL_EXHAUSTED") && (
              <div className="play-turn-error__actions mt-2 flex flex-wrap gap-2">
                {canRetryTurn && (
                  <button
                    type="button"
                    onClick={() => api.continueLastMessage()}
                    className="play-turn-error__action rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1 font-medium transition-colors hover:bg-destructive/20"
                  >
                    {t("retryTurn")}
                  </button>
                )}
                {failure.code === "FREE_POOL_EXHAUSTED" && (
                  <button
                    type="button"
                    onClick={() => api.setModel(FALLBACK_MODEL_ID)}
                    className="play-turn-error__action rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1 font-medium transition-colors hover:bg-destructive/20"
                  >
                    {t("switchModel")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {!isUser && !isSystem && !isStreaming && (activeSwipe ? activeSwipe.modelFallback : message.modelFallback) && (
          <ModelFallbackBadge record={(activeSwipe ? activeSwipe.modelFallback : message.modelFallback)!} />
        )}

        {/* Swipe controls — separate centered row */}
        {!isStreaming && !dimmed && swipeControls && (
          <div className="touch-reveal mt-2 flex justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            {swipeControls}
          </div>
        )}

        {/* Hover-reveal actions + metadata. flex-wrap: on touch the action
            buttons grow to 40px targets — metadata wraps below on narrow
            phones instead of squeezing the buttons. */}
        {!isStreaming && !dimmed && (children || hasMetadata) && (
          <div className="touch-reveal mt-1 flex flex-wrap items-start justify-between gap-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
            <div className="min-w-0 flex-1">
              {children}
            </div>
            {hasMetadata && (
              <p
                className="shrink-0 text-[11px] text-muted-foreground/35"
                title={metadataTitle}
              >
                {(message.generationTimeMs! / 1000).toFixed(1)}s
                {message.model
                  ? ` \u00b7 ${message.model.split("/").pop()}`
                  : ""}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Memoized message bubble — skips re-render when props haven't changed.
 * This is critical for performance: during streaming, only the active
 * streaming bubble re-renders, not the 500 completed messages above it.
 */
export const MessageBubble = React.memo(MessageBubbleInner, (prev, next) => {
  // Return true = skip re-render (props are equal)
  if (prev.message !== next.message) return false;
  if (prev.isStreaming !== next.isStreaming) return false;
  if (prev.streamingContent !== next.streamingContent) return false;
  if (prev.streamingReasoning !== next.streamingReasoning) return false;
  if (prev.dimmed !== next.dimmed) return false;
  if (prev.showRoleLabel !== next.showRoleLabel) return false;
  if (prev.isEditing !== next.isEditing) return false;
  if (prev.isSavingEdit !== next.isSavingEdit) return false;
  if (prev.isLastMessage !== next.isLastMessage) return false;
  if (prev.variables !== next.variables) return false;
  if (prev.editContent !== next.editContent) return false;
  if (prev.rendererComponent !== next.rendererComponent) return false;
  if (prev.messageIndex !== next.messageIndex) return false;
  if ((prev.isEditing || next.isEditing) && (prev.onEditContentChange !== next.onEditContentChange
    || prev.onSaveEdit !== next.onSaveEdit || prev.onCancelEdit !== next.onCancelEdit)) return false;
  // Action-row dependencies (isLast flags, swipe count, status) live inside the
  // children/swipeControls elements, which this comparator can't diff.
  if (prev.actionsKey !== next.actionsKey) return false;
  return true;
});
import { ModelFallbackBadge } from "./model-fallback-card";
