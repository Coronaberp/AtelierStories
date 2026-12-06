import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useChatStore } from "@/stores/chat";
import {
  ArrowLeft,
  BookOpen,
  Library,
  PanelRight,
  Undo2,
  MoreHorizontal,
  Maximize,
  Minimize,
  Download,
  CodeXml,
} from "lucide-react";
import { PlayZoomControl } from "./play-zoom-control";
import { TipButton } from "@/edition/slots";
import { useFeature } from "@/edition/edition";
import { useImmersiveMode } from "@/hooks/use-fullscreen";
import { isTouchDevice } from "@/hooks/use-touch-device";
import { useUiStore } from "@/stores/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { TopBarAccountControls } from "@/components/layout/top-bar";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { confirmAction } from "@/components/ui/global-confirm-dialog";
import { safeParseWorldDef } from "@/lib/utils";
import { useOpenWorldPreview } from "@/edition/slots";


interface SessionHeaderProps {
  showSidebarToggle?: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onBack: () => void;
}

export function SessionHeader({
  showSidebarToggle,
  sidebarOpen,
  onToggleSidebar,
  onBack,
}: SessionHeaderProps) {
  const { t } = useTranslation(["chat", "common"]);
  const session = useChatStore(s => s.session);
  const messages = useChatStore(s => s.messages);
  const isStreaming = useChatStore(s => s.isStreaming);
  const streamStartTime = useChatStore(s => s.streamStartTime);
  const revertLastExchange = useChatStore(s => s.revertLastExchange);
  const { openWorldPreview } = useOpenWorldPreview(session?.id);
  const billingEnabled = useFeature("billing");
  const hubEnabled = useFeature("hub");

  const { isImmersive, toggle: toggleImmersive } = useImmersiveMode();

  const handleOpenCardOverview = () => {
    if (session?.worldId) {
      void openWorldPreview(session.worldId, { sessionId: session.id, openedFromPlaySession: true });
    }
  };

  // F11 immersive mode shortcut (desktop only)
  useEffect(() => {
    if (isTouchDevice()) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        toggleImmersive();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleImmersive]);

  if (!session) return null;

  const worldDef = safeParseWorldDef(session.world?.schema);
  const characterEntry = worldDef?.entries?.find((e) => e.role === "character");
  const characterName =
    characterEntry?.name ?? worldDef?.characters?.[0]?.name ?? "AI";
  const worldName = session.world?.name ?? t("unknownWorld");
  const worldId = session.worldId;
  const creatorId = session.world?.creatorId;
  const currentUserId = session.currentUser?.id;

  return (
    <div className="play-header-shell shrink-0 border-b border-border">
      <div className="play-header-inner play-session-header">
        <div className="play-header-leading">
          <button
            onClick={onBack}
            aria-label={t("replay.back")}
            title={t("replay.back")}
            className="play-header-icon-button hover-surface rounded-md text-muted-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="play-header-title-group min-w-0 flex-1 overflow-hidden">
            <h2 className="play-header-title truncate text-[0.95rem] font-medium text-foreground">
              {worldName}
            </h2>
            <p className="play-header-subtitle truncate text-xs text-muted-foreground/50">
              {characterName}
            </p>
          </div>
        </div>

        <div className="play-header-actions play-header-actions--desktop">
          {isStreaming && streamStartTime && (
            <StreamingTimer startTime={streamStartTime} />
          )}

          <PlayZoomControl />
          <button className="play-header-action-button rounded-md" disabled={isStreaming} title={t("library.title")} onClick={() => useUiStore.getState().openSessionManager()}><Library className="size-4" /></button>

          {billingEnabled && (
          <TipButton
            worldId={worldId}
            worldName={worldName}
            currentUserId={currentUserId}
            creatorId={creatorId}
            variant="header"
          />
          )}

          {hubEnabled && (
          <button
            onClick={handleOpenCardOverview}
            className="play-header-action-button rounded-md text-muted-foreground transition-colors hover:text-foreground"
            title={t("header.cardOverview")}
          >
            <BookOpen className="h-4 w-4" />
          </button>
          )}

          <HoldToConfirm
            intent="revert"
            onClick={() => void revertLastExchange()}
            disabled={isStreaming || messages.length < 2}
            className="play-header-action-button rounded-md text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-20"
            title={t("header.revertLastExchange")}
          >
            <Undo2 className="h-4 w-4" />
          </HoldToConfirm>

          <button
            onClick={toggleImmersive}
            className={`play-header-action-button rounded-md transition-colors ${
              isImmersive
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title={isImmersive ? t("header.exitFullscreen") : t("header.fullscreen")}
          >
            {isImmersive ? (
              <Minimize className="h-4 w-4" />
            ) : (
              <Maximize className="h-4 w-4" />
            )}
          </button>

          {showSidebarToggle && (
            <button
              onClick={onToggleSidebar}
              className={`play-header-action-button rounded-md transition-colors ${
                sidebarOpen
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title={sidebarOpen ? t("header.hideComponents") : t("header.showComponents")}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="play-header-mobile-trailing">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="play-header-mobile-menu rounded-md text-muted-foreground transition-colors hover:text-foreground"
                title={t("header.moreActions")}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => window.postMessage({ type: "yumina:view-raw-output" }, window.location.origin)}>
                <CodeXml className="mr-2 h-3.5 w-3.5" />
                {t("debug.details", { defaultValue: "Generation details" })}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={isStreaming} onSelect={() => useUiStore.getState().openSessionManager()}><Library />{t("library.title")}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => useUiStore.getState().openSessionExport()} disabled={isStreaming}>
                <Download className="mr-2 h-4 w-4" />Export / import chat
              </DropdownMenuItem>
              {hubEnabled && (
              <DropdownMenuItem
                onClick={handleOpenCardOverview}
              >
                <BookOpen className="mr-2 h-4 w-4" />
                {t("header.cardOverview")}
              </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onSelect={async () => {
                  const label = t("header.revertLastExchange");
                  if (await confirmAction(label, { tone: "destructive", intent: "revert", confirmLabel: label })) {
                    await revertLastExchange();
                  }
                }}
                disabled={isStreaming || messages.length < 2}
              >
                <Undo2 className="mr-2 h-4 w-4" />
                {t("header.revertLastExchange")}
              </DropdownMenuItem>
              {showSidebarToggle && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onToggleSidebar}>
                    <PanelRight className="mr-2 h-4 w-4" />
                    {sidebarOpen ? t("header.hideComponents") : t("header.showComponents")}
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={toggleImmersive}>
                {isImmersive ? (
                  <Minimize className="mr-2 h-4 w-4" />
                ) : (
                  <Maximize className="mr-2 h-4 w-4" />
                )}
                {isImmersive ? t("header.exitFullscreen") : t("header.fullscreen")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <TopBarAccountControls />
        </div>

        <div className="play-header-account">
          <TopBarAccountControls />
        </div>
      </div>
    </div>
  );
}

function StreamingTimer({ startTime }: { startTime: number }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 100);
    return () => clearInterval(interval);
  }, [startTime]);

  return (
    <div className="play-header-timer">
      <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
      <span className="text-xs text-muted-foreground/50">
        {(elapsed / 1000).toFixed(1)}s
      </span>
    </div>
  );
}
