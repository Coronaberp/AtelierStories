import { BackButton } from "@/components/ui/back-button";
import { Image as PortraitImage } from "@radix-ui/react-avatar";
import { resolveImageUrl } from "@/lib/asset-url";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import "./card-workspace.css";
import { RoutesSection } from "../editor/sections/routes";
import { EndingsSection } from "../editor/sections/endings";
import { ModalHeader } from "../../components/ui/modal-surface";
import { ModalFrame, ModalPanel } from "@/components/ui/dialog";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { navigateBackSafely } from "@/lib/safe-back";
import type { IDockviewPanelProps } from "dockview-react";
import { Check,
  ChevronDown,
  ChevronRight,
  Download,
  GripHorizontal,
  Layers2,
  Loader2,
  Maximize2,
  Ellipsis,
  Pencil,
  Package,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Star,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEditorStore } from "@/stores/editor";
import { useWorldsStore } from "@/stores/worlds";
import { useStudioStore } from "@/stores/studio";
import type { YuminaBundle } from "@yumina/engine";
import { BundleCreator, BundleImporter, ImportBundleModal, WorldPublishModal } from "@/edition/slots";
import { useEdition } from "@/edition/edition";
import { useCardExportOptions } from "../editor/use-card-export-options";
import { LocalPublicationControl } from "../editor/local-publication-control";
import { LockedEditorFields } from "../editor/components/locked-editor-fields";
import { ReviewStateControl } from "../editor/review-state-control";
import { feedback } from "@/lib/feedback";
import { AudioSection } from "../editor/sections/audio";
import { BehaviorsSection } from "../editor/sections/behaviors-section";
import { EntriesSection } from "../editor/sections/entries";
import { VariablesSection } from "../editor/sections/variables";
import {
  AiChatPanel,
  AudioPanel,
  BundlesPanel,
  FirstMessagePanel,
  LorebookPanel,
  OverviewPanel,
  PlaytestPanel,
  RulesPanel,
  SidebarPanel,
  VariablesPanel,
} from "./panels";
import { isStudioPersonasLink, migrateStudioPanelDestination, type StudioNarrativeView } from "./studio-page-catalog";
import { CustomUiPanel, ChaptersPanel, CharacterShowcasePanel, VnSpritesPanel, VnBackgroundsPanel } from "./panels/editor-panels";
import { FloatingLittleIdot } from "./floating-little-idot";
import { CardDetailsPanel, MechanicsPanel, PresentationPanel } from "./panels/grouped-authoring";
import { WorkspaceIcon, type WorkspacePanel } from "./workspace-icon";
import { usePlaytestDirect, type ChooseDirectPassage, type DirectPlaytestAnchor } from "./panels/direct-playtest";
import type { ToolCall } from "./lib/types";
import { buildReviewDiffTokens } from "./lib/review-diff";


import { NarrativesSection } from "../editor/sections/narratives";
import { FirstMessageSection } from "../editor/sections/first-message";
import { ChaptersSection } from "../editor/sections/chapters";
import { ComponentsSection } from "../editor/sections/components";
import { CharacterShowcaseSection } from "../editor/sections/character-showcase";
import { VnSpritesSection, VnBackgroundsSection } from "../editor/sections/visual-novel";
import { OverviewSection } from "../editor/sections/overview";

const tabSections = {
  mechanics: MechanicsPanel, presentation: PresentationPanel, "card-details": CardDetailsPanel,
  chapters: ChaptersSection, "first-message": FirstMessageSection, variables: VariablesSection,
  rules: BehaviorsSection, routes: RoutesSection, endings: EndingsSection,
  "custom-ui": ComponentsSection, audio: AudioSection, "character-showcase": CharacterShowcaseSection,
  "vn-sprites": VnSpritesSection, "vn-backgrounds": VnBackgroundsSection, overview: OverviewSection,
};

type MobilePane = "active" | "top" | "bottom";
type MobileWorkspaceMode = "single" | "split" | "review";

type MobileStudioPanelId =
  | "mechanics" | "presentation" | "card-details"
  | "narratives"
  | "ai-chat"
  | "lorebook"
  | "variables"
  | "rules"
  | "first-message"
  | "custom-ui"
  | "chapters"
  | "vn-sprites"
  | "character-showcase"
  | "vn-backgrounds"
  | "audio"
  | "overview"
  | "playtest"
  | "sidebar"
  | "marketplace" | "routes" | "endings";
type MobileStudioDestination = MobileStudioPanelId | "personas";

const ADE_GROUPS = [
  {labelKey: "studio.groups.story", items:[
    {id:"narratives", labelKey:"sections.narratives"},
    {id:"lorebook", labelKey:"studio.panels.lorebook"},
    {id:"mechanics", labelKey:"sections.mechanics"},
  ]},
  {labelKey:"studio.groups.display", items:[
    {id:"presentation", labelKey:"sections.presentation"},
    {id:"card-details", labelKey:"sections.cardDetails"},
  ]},
] as const;
function workspaceGroup(id: MobileStudioPanelId): WorkspacePanel {
  switch (id) {
    case "ai-chat": case "first-message": case "chapters": case "routes": case "endings":
      return "narratives";
    case "rules": case "variables":
      return "mechanics";
    case "sidebar": case "custom-ui": case "audio": case "vn-sprites": case "vn-backgrounds":
      return "presentation";
    case "overview": case "character-showcase":
      return "card-details";
    default:
      return id;
  }
}
type MobileLayoutState = {
  mode: MobileWorkspaceMode;
  activePanel: MobileStudioPanelId;
  topPanel: MobileStudioPanelId;
  bottomPanel: MobileStudioPanelId;
  splitPercent: number;
  narrativeViews: Partial<Record<MobilePane, StudioNarrativeView>>;
};

const DEFAULT_MOBILE_LAYOUT: MobileLayoutState = {
  mode: "single",
  activePanel: "narratives",
  topPanel: "narratives",
  bottomPanel: "lorebook",
  splitPercent: 50,
  narrativeViews: {},
};

type MobileReviewPayload = {
  title: string;
  toolName: string;
  changed: string;
  original: string;
};

type MobileServerReviewPayload = MobileReviewPayload & {
  source?: string;
};

const MOBILE_PANEL_COMPONENTS: Record<MobileStudioPanelId, React.FC<IDockviewPanelProps>> = {
  narratives: () => <NarrativesSection />,
  mechanics: () => <MechanicsPanel/>, presentation: () => <PresentationPanel/>, "card-details": () => <CardDetailsPanel/>,
  "ai-chat": AiChatPanel,
  lorebook: LorebookPanel,
  variables: VariablesPanel,
  rules: RulesPanel,
  "first-message": FirstMessagePanel,
  "custom-ui": CustomUiPanel,
  "character-showcase": CharacterShowcasePanel,
  "vn-sprites": VnSpritesPanel,
  chapters: ChaptersPanel,
  "vn-backgrounds": VnBackgroundsPanel,
  audio: AudioPanel,
  overview: OverviewPanel,
  playtest: PlaytestPanel,
  sidebar: SidebarPanel,
  routes: RoutesSection, endings: EndingsSection,
  marketplace: BundlesPanel,
};

const MOBILE_PANEL_LABEL_KEYS: Record<MobileStudioPanelId, string> = {
  narratives: "sections.narratives", mechanics: "sections.mechanics", presentation: "sections.presentation", "card-details": "sections.cardDetails",
  "ai-chat": "studio.panels.aiAssistant",
  lorebook: "studio.panels.lorebook",
  variables: "studio.panels.variables",
  rules: "studio.panels.behaviors",
  "first-message": "studio.panels.firstMessage",
  "custom-ui": "sections.customUI",
  "character-showcase": "sections.characterShowcase",
  "vn-sprites": "sections.vnSprites",
  chapters: "sections.chapters",
  "vn-backgrounds": "sections.vnBackgrounds",
  audio: "studio.panels.audio",
  overview: "studio.panels.overview",
  playtest: "studio.panels.playtest",
  sidebar: "studio.panels.previewControls",
  routes: "sections.routes", endings: "sections.endings",
  marketplace: "studio.panels.marketplace",
};

const MOBILE_PANEL_IDS = new Set<MobileStudioPanelId>(Object.keys(MOBILE_PANEL_COMPONENTS) as MobileStudioPanelId[]);
// These panels create sessions, agent work, or imports. Read-only Studio
// keeps the authoring panels available for browsing and copying.
const PANELS_REQUIRING_WRITES = new Set(["ai-chat", "playtest", "marketplace"]);

function studioPanelGroups(readOnly: boolean) {
  if (!readOnly) return ADE_GROUPS;
  return ADE_GROUPS.map(group => ({
    ...group,
    items: group.items.filter(item => !PANELS_REQUIRING_WRITES.has(item.id)),
  })).filter(group => group.items.length);
}

const MIN_SPLIT_PERCENT = 28;
const MAX_SPLIT_PERCENT = 72;

function getMobileLayoutKey(worldId: string) {
  return `yumina-studio-mobile-layout-${worldId}`;
}

function isMobileStudioPanelId(id: string): id is MobileStudioPanelId {
  return MOBILE_PANEL_IDS.has(id as MobileStudioPanelId);
}

function mobilePanelDestination(id: string) {
  const { panelId, narrativeView } = migrateStudioPanelDestination(id);
  return { panel: isMobileStudioPanelId(panelId) ? workspaceGroup(panelId) : undefined, narrativeView };
}

function loadPinnedPanels(pinKey: string): MobileStudioPanelId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(pinKey) ?? '["lorebook"]');
    if (!Array.isArray(saved)) return ["lorebook"];
    return [...new Set(saved.flatMap(id => {
      if (typeof id !== "string") return [];
      const { panel } = mobilePanelDestination(id);
      return panel && panel !== "narratives" ? [panel] : [];
    }))];
  } catch {
    return ["lorebook"];
  }
}

function clampSplitPercent(value: number) {
  if (!Number.isFinite(value)) return DEFAULT_MOBILE_LAYOUT.splitPercent;
  return Math.max(MIN_SPLIT_PERCENT, Math.min(MAX_SPLIT_PERCENT, Math.round(value)));
}

function isMobileWorkspaceMode(mode: unknown): mode is MobileWorkspaceMode {
  return mode === "single" || mode === "split" || mode === "review";
}

function loadMobileLayout(worldId: string | null): MobileLayoutState {
  if (typeof window === "undefined") return DEFAULT_MOBILE_LAYOUT;

  try {
    const saved = localStorage.getItem(getMobileLayoutKey(worldId ?? "new"));
    if (!saved) return DEFAULT_MOBILE_LAYOUT;
    const parsed = JSON.parse(saved) as Partial<MobileLayoutState>;
    const narrativeViews: MobileLayoutState["narrativeViews"] = {};
    for (const pane of ["active", "top", "bottom"] as const) {
      const slot = `${pane}Panel` as const;
      const destination = parsed[slot];
      if (typeof destination !== "string") continue;
      const { panel, narrativeView } = mobilePanelDestination(destination);
      parsed[slot] = panel;
      if (panel === "narratives" && (narrativeView === "personas" || parsed.narrativeViews?.[pane] === "personas")) {
        narrativeViews[pane] = "personas";
      }
    }
    return {
      mode: isMobileWorkspaceMode(parsed.mode) ? parsed.mode : DEFAULT_MOBILE_LAYOUT.mode,
      activePanel: parsed.activePanel && isMobileStudioPanelId(parsed.activePanel) ? parsed.activePanel : DEFAULT_MOBILE_LAYOUT.activePanel,
      topPanel: parsed.topPanel && isMobileStudioPanelId(parsed.topPanel) ? parsed.topPanel : DEFAULT_MOBILE_LAYOUT.topPanel,
      bottomPanel: parsed.bottomPanel && isMobileStudioPanelId(parsed.bottomPanel) ? parsed.bottomPanel : DEFAULT_MOBILE_LAYOUT.bottomPanel,
      splitPercent: clampSplitPercent(parsed.splitPercent ?? DEFAULT_MOBILE_LAYOUT.splitPercent),
      narrativeViews,
    };
  } catch {
    return DEFAULT_MOBILE_LAYOUT;
  }
}

function initialMobileLayout(worldId: string | null, opensPersonas: boolean): MobileLayoutState {
  const layout = loadMobileLayout(worldId);
  return {
    ...layout,
    mode: "single",
    activePanel: "narratives",
    narrativeViews: opensPersonas ? { ...layout.narrativeViews, active: "personas" } : layout.narrativeViews,
  };
}

function saveMobileLayout(worldId: string | null, layout: MobileLayoutState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getMobileLayoutKey(worldId ?? "new"), JSON.stringify({
      ...layout,
      mode: layout.mode === "review" ? "single" : layout.mode,
    }));
  } catch {
    // Layout persistence is a convenience; editor data is saved separately.
  }
}

function parseToolArgs(toolCall: ToolCall): Record<string, unknown> {
  try {
    return JSON.parse(toolCall.function.arguments || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

function formatReviewValue(value: unknown) {
  if (typeof value === "string") return value.trim() || "(empty)";
  if (value === undefined || value === null) return "(empty)";
  return JSON.stringify(value, null, 2);
}

function summarizeEntity(entity: unknown) {
  if (!entity || typeof entity !== "object") return null;
  const record = entity as Record<string, unknown>;
  const summary: Record<string, unknown> = {};
  for (const key of ["id", "name", "content", "description", "behaviorRules", "defaultValue", "type", "enabled", "section", "role"]) {
    if (record[key] !== undefined) summary[key] = record[key];
  }
  return Object.keys(summary).length > 0 ? summary : record;
}

function findExistingEntity(args: Record<string, unknown>, collection: unknown[] | undefined) {
  const id = typeof args.id === "string" ? args.id : null;
  const name = typeof args.name === "string" ? args.name : null;
  return collection?.find((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (id && record.id === id) || (name && record.name === name);
  });
}

function buildMobileReviewPayload(toolCall: ToolCall): MobileReviewPayload {
  const args = parseToolArgs(toolCall);
  const draft = useEditorStore.getState().worldDraft as unknown as Record<string, unknown>;
  const toolName = toolCall.function.name;
  const title = formatReviewValue(args.name ?? args.id ?? toolName);
  const noOriginal = "No existing version.";

  if (toolName === "write_entry") {
    const existing = findExistingEntity(args, draft.entries as unknown[]);
    return {
      title,
      toolName,
      changed: formatReviewValue(args.content ?? args),
      original: existing ? formatReviewValue((existing as Record<string, unknown>).content ?? summarizeEntity(existing)) : noOriginal,
    };
  }

  if (toolName === "write_variable") {
    const existing = findExistingEntity(args, draft.variables as unknown[]);
    return {
      title,
      toolName,
      changed: formatReviewValue(args.behaviorRules ?? args.description ?? args),
      original: existing ? formatReviewValue((existing as Record<string, unknown>).behaviorRules ?? summarizeEntity(existing)) : noOriginal,
    };
  }

  if (toolName === "write_behavior") {
    const existing = findExistingEntity(args, draft.reactions as unknown[]);
    return {
      title,
      toolName,
      changed: formatReviewValue(args),
      original: existing ? formatReviewValue(summarizeEntity(existing)) : noOriginal,
    };
  }

  if (toolName === "write_status_visualization" || toolName === "edit_status_visualization") {
    const files = (draft.rootComponent as Record<string, unknown> | undefined)?.files as Record<string, string> | undefined;
    return {
      title: "Visualizations · Custom layout",
      toolName,
      changed: formatReviewValue(args.layoutCode ?? args.new_code ?? args),
      original: formatReviewValue(args.old_code ?? files?.["status-layout.tsx"] ?? noOriginal),
    };
  }

  if (toolName === "write_custom_ui") {
    const files = (draft.rootComponent as Record<string, unknown> | undefined)?.files as Record<string, string> | undefined;
    const id = typeof args.id === "string" ? args.id : "index.tsx";
    return {
      title: id,
      toolName,
      changed: formatReviewValue(args.tsxCode ?? args),
      original: files?.[id] ? formatReviewValue(files[id]) : noOriginal,
    };
  }

  if (toolName === "edit_custom_ui") {
    return {
      title,
      toolName,
      changed: formatReviewValue(args.new_code ?? args),
      original: formatReviewValue(args.old_code ?? noOriginal),
    };
  }

  if (toolName === "write_audio") {
    const existing = findExistingEntity(args, draft.audioTracks as unknown[]);
    return {
      title,
      toolName,
      changed: formatReviewValue(args),
      original: existing ? formatReviewValue(summarizeEntity(existing)) : noOriginal,
    };
  }

  if (toolName === "delete_entities") {
    const ids = Array.isArray(args.ids) ? args.ids.filter((id): id is string => typeof id === "string") : [];
    const collections = [
      ...(draft.entries as unknown[] | undefined ?? []),
      ...(draft.variables as unknown[] | undefined ?? []),
      ...(draft.reactions as unknown[] | undefined ?? []),
      ...(draft.rules as unknown[] | undefined ?? []),
      ...(draft.audioTracks as unknown[] | undefined ?? []),
    ];
    const files = (draft.rootComponent as Record<string, unknown> | undefined)?.files as Record<string, string> | undefined;
    const originals = ids.map((id) => {
      const entity = collections.find((item) => item && typeof item === "object" && (item as Record<string, unknown>).id === id);
      if (entity) return { id, original: summarizeEntity(entity) };
      if (files?.[id]) return { id, original: files[id] };
      return { id, original: "Not found in current draft." };
    });
    return {
      title: ids.join(", ") || toolName,
      toolName,
      changed: "This action deletes the listed item(s).",
      original: formatReviewValue(originals),
    };
  }

  return {
    title,
    toolName,
    changed: formatReviewValue(args),
    original: noOriginal,
  };
}

function MobilePanelRenderer({ panelId, narrativeView, onNarrativeViewChange }: {
  panelId: MobileStudioPanelId;
  narrativeView?: StudioNarrativeView;
  onNarrativeViewChange?: (view?: StudioNarrativeView) => void;
}) {
  const readOnly = useEditorStore(s => s.editingLocked || s.readOnlyInspect || s.guestMode);
  if (readOnly && PANELS_REQUIRING_WRITES.has(panelId)) return null;
  if (panelId === "narratives") {
    return <NarrativesSection key={narrativeView ?? "outline"} initialView={narrativeView} onViewChange={onNarrativeViewChange} />;
  }
  if (panelId === "lorebook") {
    return <EntriesSection compact mobileListMode />;
  }
  if (panelId === "variables") {
    return <VariablesSection compact mobileListMode />;
  }
  if (panelId === "rules") {
    return <BehaviorsSection compact mobileListMode />;
  }
  if (panelId === "audio") {
    return <AudioSection compact mobileListMode />;
  }

  const Component = MOBILE_PANEL_COMPONENTS[panelId];
  return <Component {...({} as IDockviewPanelProps)} />;
}

function MobilePaneFrame({
  pane,
  panelId,
  focused,
  onPickPanel,
  onFocus,
  narrativeView,
  onNarrativeViewChange,
}: {
  pane: MobilePane;
  panelId: MobileStudioPanelId;
  focused: boolean;
  onPickPanel: (pane: MobilePane) => void;
  onFocus: (pane: MobilePane) => void;
  narrativeView?: StudioNarrativeView;
  onNarrativeViewChange?: (view?: StudioNarrativeView) => void;
}) {
  const { t } = useTranslation("editor");
  const paneLabel = pane === "active"
    ? t("studio.mobile.workspacePane")
    : pane === "top"
      ? t("studio.mobile.topPane")
      : t("studio.mobile.bottomPane");
  const panelLabel = t(MOBILE_PANEL_LABEL_KEYS[panelId] as never);

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-background shadow-[0_18px_45px_rgba(0,0,0,0.18)]">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border/60 bg-muted/30 px-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
            {paneLabel}
          </div>
          <div className="truncate text-xs font-semibold text-foreground">
            {panelLabel}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onPickPanel(pane)}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-background/80 px-2 text-[11px] font-medium text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
        >
          <Layers2 className="h-3.5 w-3.5" />
          {t("studio.mobile.switchPanel")}
        </button>
        {focused && pane !== "active" ? (
          <BackButton onClick={() => onFocus(pane)} title={t("studio.mobile.backToSplit")} />
        ) : (
          <button
            type="button"
            onClick={() => onFocus(pane)}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-full border transition",
              focused ? "border-primary bg-primary text-primary-foreground" : "border-border/70 bg-background/80 text-muted-foreground hover:border-primary/60 hover:text-foreground",
            )}
            title={pane === "active" ? t("studio.mobile.openSplit") : t("studio.mobile.focusPane")}
          >
            {focused ? <X className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <MobilePanelRenderer panelId={panelId} narrativeView={narrativeView} onNarrativeViewChange={onNarrativeViewChange} />
      </div>
    </section>
  );
}

function MobilePanelPicker({
  open,
  pane,
  currentPanel,
  readOnly,
  onClose,
  onSelect,
}: {
  open: boolean;
  pane: MobilePane | null;
  currentPanel: MobileStudioPanelId;
  readOnly: boolean;
  onClose: () => void;
  onSelect: (panelId: MobileStudioPanelId) => void;
}) {
  const { t } = useTranslation("editor");
  const groups = studioPanelGroups(readOnly);

  if (!open || !pane) return null;

  return (
    <ModalFrame onDismiss={onClose}>
        <ModalPanel aria-label={t("studio.mobile.choosePanel")} overlayClassName="z-50" className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem)] overflow-hidden p-0 gap-0 z-50" onClick={(event) => event.stopPropagation()}>
        <ModalHeader asChild><div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-foreground">{t("studio.mobile.choosePanel")}</div>
            <div className="text-xs text-muted-foreground">
              {pane === "active"
                ? t("studio.mobile.workspacePane")
                : pane === "top"
                  ? t("studio.mobile.topPane")
                  : t("studio.mobile.bottomPane")}
            </div>
          </div>
          <button data-vn-dialog-close="" aria-label={t("common:action.close", "Close")}
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div></ModalHeader>
        <div className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-5.75rem)] space-y-3 overflow-y-auto px-4 py-3">
          {groups.map(group => (
            <div key={group.labelKey} className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                {t(group.labelKey as never)}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {group.items.map(item => {
                  const id = item.id as MobileStudioPanelId;
                  const active = id === currentPanel;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(id)}
                      className={cn(
                        "flex min-h-12 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition",
                        active
                          ? "border-primary/70 bg-primary/10 text-foreground"
                          : "border-border/70 bg-muted/20 text-muted-foreground hover:border-primary/50 hover:text-foreground",
                      )}
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-background/80">
                        <WorkspaceIcon name={item.id} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {t(item.labelKey as never)}
                      </span>
                      {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </ModalPanel>
    </ModalFrame>
  );
}

function MobileReviewDiff({
  original,
  changed,
}: {
  original: string;
  changed: string;
}) {
  const { t } = useTranslation("editor");
  const tokens = useMemo(() => buildReviewDiffTokens(original, changed), [changed, original]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 bg-muted/30 px-3 py-2 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-lime-400 px-2 py-1 font-semibold text-black">
          <span className="font-mono">+</span>
          {t("studio.mobile.addedText")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-300 px-2 py-1 font-semibold text-black">
          <span className="font-mono">-</span>
          {t("studio.mobile.deletedText")}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-background">
        <div className="min-h-full whitespace-pre-wrap break-words px-3 py-3 font-mono text-[11px] leading-6 text-muted-foreground">
          {tokens.map((token, index) => (
            <span
              key={`${token.type}-${index}`}
              className={cn(
                token.type === "added" && "rounded-sm bg-lime-400 px-0.5 font-semibold text-black",
                token.type === "removed" && "rounded-sm bg-orange-300 px-0.5 font-semibold text-black line-through decoration-black/80",
              )}
            >
              {token.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MobileReviewFrame({
  review,
  loading,
  onBackToAgent,
  onOpenSplit,
}: {
  review: MobileReviewPayload;
  loading?: boolean;
  onBackToAgent: () => void;
  onOpenSplit: () => void;
}) {
  const { t } = useTranslation("editor");

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-background shadow-[0_18px_45px_rgba(0,0,0,0.18)]">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 bg-muted/30 px-3">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
            {t("studio.mobile.reviewMode")}
          </div>
          <div className="truncate text-xs font-semibold text-foreground">
            {review.title}
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSplit}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-background/80 px-2 text-[11px] font-medium text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
        >
          <Layers2 className="h-3.5 w-3.5" />
          {t("studio.mobile.openSplit")}
        </button>
        <BackButton
          type="button"
          onClick={onBackToAgent}
          title={t("studio.mobile.backToAgent")} />
      </div>
      {loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center bg-background p-6 text-xs text-muted-foreground">
          {t("studio.proposal.compareLoading")}
        </div>
      ) : (
        <MobileReviewDiff original={review.original} changed={review.changed} />
      )}
    </section>
  );
}

export function MobileStudioShell() {
  const { t } = useTranslation("editor");
  const router = useRouter();
  const worldDraft = useEditorStore(s => s.worldDraft);
  const serverWorldId = useEditorStore(s => s.serverWorldId);
  const isDirty = useEditorStore(s => s.isDirty);
  const saving = useEditorStore(s => s.saving);
  const { options: exportOptions } = useCardExportOptions({ worldId: serverWorldId, disabled: saving });
  const saveDraft = useEditorStore(s => s.saveDraft);
  const setField = useEditorStore(s => s.setField);
  const canUndo = useEditorStore(s => s.canUndo);
  const canRedo = useEditorStore(s => s.canRedo);
  const undo = useEditorStore(s => s.undo);
  const redo = useEditorStore(s => s.redo);
  const variants = useEditorStore(s => s.variants);
  const variantsLoading = useEditorStore(s => s.variantsLoading);
  const variantLabel = useEditorStore(s => s.variantLabel);
  const editingLocked = useEditorStore(s => s.editingLocked);
  const guestMode = useEditorStore(s => s.guestMode);
  const readOnlyInspect = useEditorStore(s => s.readOnlyInspect || s.editingLocked || s.guestMode);
  const mode = useStudioStore(s => s.mode);
  const pendingAuthoringTask = useStudioStore(s => s.pendingAuthoringTask);
  const opensPersonas = useRouterState({ select: state => isStudioPersonasLink(state.location.search) });
  const [agentOpen, setAgentOpen] = useState(false);
  const lastEditor = useRef<MobileStudioDestination>("narratives");
  const setMode = useStudioStore(s => s.setMode);
  const [layout, setLayout] = useState<MobileLayoutState>(() => initialMobileLayout(serverWorldId, opensPersonas));
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [entryId, setEntryId] = useState<string>();
  const [manageLore, setManageLore] = useState(false);
  const [search, setSearch] = useState("");
  const pinKey = "studio-card-tabs-" + serverWorldId;
  const [pinned, setPinned] = useState<MobileStudioPanelId[]>(() => loadPinnedPanels(pinKey));
  const [focusedPane, setFocusedPane] = useState<MobilePane | null>(null);
  const [pickerPane, setPickerPane] = useState<MobilePane | null>(null);
  const [reviewPayload, setReviewPayload] = useState<MobileReviewPayload | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showBundleCreator, setShowBundleCreator] = useState(false);
  const [importingBundle, setImportingBundle] = useState<YuminaBundle | null>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ pointerId: number } | null>(null);
  const apiBase = import.meta.env.VITE_API_URL || "";

  useEffect(() => {
    setAgentOpen(false);
    usePlaytestDirect.setState({request:null});
    setLayout(initialMobileLayout(serverWorldId, opensPersonas));
    setFocusedPane(null);
    setPickerPane(null);
    setReviewPayload(null);
    setReviewLoading(false);
  }, [serverWorldId, opensPersonas]);

  useEffect(() => {
    const migrated = loadPinnedPanels(pinKey);
    setPinned(migrated);
    try { localStorage.setItem(pinKey, JSON.stringify(migrated)); } catch { /* Optional layout preference. */ }
  }, [pinKey]);

  useEffect(() => {
    saveMobileLayout(serverWorldId, layout);
  }, [layout, serverWorldId]);

  const updateLayout = useCallback((updates: Partial<MobileLayoutState>) => {
    setLayout(current => ({
      ...current,
      ...updates,
      splitPercent: clampSplitPercent(updates.splitPercent ?? current.splitPercent),
    }));
  }, []);

  const updateNarrativeView = useCallback((pane: MobilePane, view?: StudioNarrativeView) => {
    setLayout(current => current.narrativeViews[pane] === view
      ? current
      : { ...current, narrativeViews: { ...current.narrativeViews, [pane]: view } });
  }, []);

  const [showPublishModal, setShowPublishModal] = useState(false);
  const { features } = useEdition();
  const handleSave = useCallback(async () => {
    if (readOnlyInspect) return;
    saveMobileLayout(serverWorldId, layout);
    await saveDraft();
  }, [layout, readOnlyInspect, saveDraft, serverWorldId]);

  // Publish / submit-for-review from mobile Studio — same flow as the classic
  // editor + desktop Studio. A draft variant goes through first-publish review.
  const handlePublishClick = useCallback(async () => {
    if (readOnlyInspect) return;
    saveMobileLayout(serverWorldId, layout);
    if (useEditorStore.getState().isDirty) {
      const ok = await saveDraft();
      if (!ok) return;
    }
    if (!useEditorStore.getState().serverWorldId) {
      feedback.error(t("shell.saveWorldFirst", "Save the world first"));
      return;
    }
    setShowPublishModal(true);
  }, [layout, readOnlyInspect, saveDraft, serverWorldId, t]);

  const handleVariantSwitch = useCallback(
    async (targetWorldId: string) => {
      if (targetWorldId === serverWorldId || saving) return;
      saveMobileLayout(serverWorldId, layout);
      const store = useEditorStore.getState();
      if (store.isDirty && !readOnlyInspect) {
        const saved = await store.saveDraft();
        if (!saved) return;
      }
      router.navigate({
        to: "/app/studio/$worldId",
        params: { worldId: targetWorldId },
      });
    },
    [layout, readOnlyInspect, router, saving, serverWorldId],
  );

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    if (focusedPane) return;
    dragStateRef.current = { pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, [focusedPane]);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current || dragStateRef.current.pointerId !== event.pointerId) return;
    const rect = splitContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const nextPercent = ((event.clientY - rect.top) / rect.height) * 100;
    updateLayout({ splitPercent: nextPercent });
  }, [updateLayout]);

  const handlePointerUp = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    if (dragStateRef.current?.pointerId === event.pointerId) {
      dragStateRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const selectPanelForPicker = useCallback((panelId: MobileStudioPanelId) => {
    if (!pickerPane || (readOnlyInspect && PANELS_REQUIRING_WRITES.has(panelId))) return;
    updateNarrativeView(pickerPane);
    updateLayout(
      pickerPane === "active"
        ? { activePanel: panelId, mode: "single" }
        : pickerPane === "top"
          ? { topPanel: panelId, mode: "split" }
          : { bottomPanel: panelId, mode: "split" },
    );
    if (panelId === "playtest") setMode("playtest");
    if (panelId !== "playtest" && mode === "playtest") setMode("edit");
    setReviewPayload(null);
    setReviewLoading(false);
    setPickerPane(null);
  }, [mode, pickerPane, readOnlyInspect, setMode, updateLayout, updateNarrativeView]);

  const resetSplit = useCallback(() => {
    updateLayout({ splitPercent: DEFAULT_MOBILE_LAYOUT.splitPercent, mode: "split" });
    setFocusedPane(null);
  }, [updateLayout]);

  const openSingleWorkspace = useCallback(() => {
    updateLayout({ mode: "single", activePanel: layout.activePanel === "playtest" && mode !== "playtest" ? "narratives" : layout.activePanel });
    setFocusedPane(null);
    setReviewPayload(null);
    setReviewLoading(false);
  }, [layout.activePanel, mode, updateLayout]);

  const openAgentWorkspace = useCallback(() => {
    if (readOnlyInspect) return;
    setAgentOpen(true);
    setReviewPayload(null);
    setReviewLoading(false);
  }, [readOnlyInspect]);

  useEffect(() => {
    if (pendingAuthoringTask?.worldId === serverWorldId) openAgentWorkspace();
  }, [pendingAuthoringTask, serverWorldId, openAgentWorkspace]);

  const openSplitWorkspace = useCallback(() => {
    updateLayout({ mode: "split" });
    setFocusedPane(null);
    setReviewPayload(null);
    setReviewLoading(false);
  }, [updateLayout]);

  const openMarketplace = useCallback(() => {
    updateLayout({ mode: "single", activePanel: "marketplace" });
    setFocusedPane(null);
    setReviewPayload(null);
    setReviewLoading(false);
  }, [updateLayout]);

  useEffect(() => {
    if (readOnlyInspect) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ toolCall?: ToolCall; agentRunId?: string }>).detail;
      if (!detail?.toolCall) return;
      const agentRunId = detail.agentRunId;
      const toolCallId = detail.toolCall.id;
      const canLoadServerReview = !!serverWorldId && !!agentRunId && !!toolCallId;
      const fallbackReview = buildMobileReviewPayload(detail.toolCall);
      setReviewPayload(fallbackReview);
      setReviewLoading(canLoadServerReview);
      setFocusedPane(null);
      updateLayout({ mode: "review" });
      if (!canLoadServerReview) return;

      fetch(`${apiBase}/api/studio/${serverWorldId}/agent/changes/${encodeURIComponent(agentRunId!)}/${encodeURIComponent(toolCallId)}`, {
        credentials: "include",
      })
        .then((res) => {
          if (!res.ok) throw new Error("Change data unavailable");
          return res.json();
        })
        .then(({ data }) => {
          if (data && typeof data === "object") {
            setReviewPayload(data as MobileServerReviewPayload);
          }
        })
        .catch(() => {})
        .finally(() => setReviewLoading(false));
    };
    window.addEventListener("yumina:studio-mobile-review", handler);
    return () => window.removeEventListener("yumina:studio-mobile-review", handler);
  }, [apiBase, readOnlyInspect, serverWorldId, updateLayout]);

  useEffect(() => {
    if (readOnlyInspect) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key === "z") {
        event.preventDefault();
        useEditorStore.getState().undo();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key === "y" || (event.shiftKey && event.key.toLowerCase() === "z"))
      ) {
        event.preventDefault();
        useEditorStore.getState().redo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "s") {
        event.preventDefault();
        const state = useEditorStore.getState();
        if (state.isDirty && !state.saving) {
          saveMobileLayout(serverWorldId, layout);
          state.saveDraft();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [layout, readOnlyInspect, serverWorldId]);

  const isPlaytest = !readOnlyInspect && mode === "playtest";
  const workspaceMode = !readOnlyInspect && reviewPayload ? "review" : layout.mode === "review" ? "single" : layout.mode;
  const canBrowsePanel = (panel: MobileStudioPanelId) => !readOnlyInspect || !PANELS_REQUIRING_WRITES.has(panel);
  const activePanel = canBrowsePanel(layout.activePanel) ? layout.activePanel : "narratives";
  const topPanel = canBrowsePanel(layout.topPanel) ? layout.topPanel : "narratives";
  const bottomPanel = canBrowsePanel(layout.bottomPanel) ? layout.bottomPanel : "lorebook";
  const focusedPanel = focusedPane === "top" ? topPanel : focusedPane === "bottom" ? bottomPanel : null;
  const pickerCurrentPanel = pickerPane === "active" ? activePanel : pickerPane === "top" ? topPanel : bottomPanel;

  function openTab(destination: MobileStudioDestination) {
    if (destination === "ai-chat") {openAgentWorkspace(); return;}
    const { panel: id, narrativeView } = mobilePanelDestination(destination);
    if (!id || !canBrowsePanel(id)) return;
    if (id === "playtest" && activePanel !== "playtest") {
      lastEditor.current = activePanel === "narratives" && layout.narrativeViews.active === "personas" ? "personas" : activePanel;
    }
    if (id !== "playtest" && usePlaytestDirect.getState().request) usePlaytestDirect.setState({request:null});
    if (activePanel !== id) useStudioStore.setState({ activePanel:id, selectedElementId:null, selectedElementType:null });

    setCatalogOpen(false);
    setManageLore(false);
    setReviewPayload(null);
    setMode(id === "playtest" ? "playtest" : "edit");
    updateLayout({ mode: "single", activePanel: id });
    updateNarrativeView("active", narrativeView);
    if (!["ai-chat", "playtest", "narratives"].includes(id) && !pinned.includes(id)) {
      const next = [...pinned, id];
      setPinned(next);
      localStorage.setItem(pinKey, JSON.stringify(next));
    }
  }
  function openDirectInWorkspace(anchor: DirectPlaytestAnchor, returnFocus: () => void, choosePassage: ChooseDirectPassage) {
    if (readOnlyInspect) return;
    usePlaytestDirect.setState({request:{anchor, choosePassage, returnToPlaytest: () => {
      setAgentOpen(false);
      requestAnimationFrame(returnFocus);
    }}});
    setAgentOpen(true);
  }
  function closeTab(id: MobileStudioPanelId) {
    const index = pinned.indexOf(id);
    const next = pinned.filter(panel => panel !== id);
    setPinned(next);
    localStorage.setItem(pinKey, JSON.stringify(next));
    if (activePanel === id) openTab(next[index] ?? next[index - 1] ?? "narratives");
  }
  const TabSection = tabSections[activePanel as keyof typeof tabSections];
  const groups = studioPanelGroups(readOnlyInspect);
  const lore = worldDraft.entries.filter(entry => entry.role !== "greeting");
  const label = (id: MobileStudioPanelId) => t(MOBILE_PANEL_LABEL_KEYS[id] as never);
  const previewLabel = isPlaytest ? t("studio.edit") : t("studio.panels.playtest");
  const isSaved = Boolean(serverWorldId) && !isDirty;
  const saveLabel = saving ? t("components.savingUi") : isSaved ? t("shell.saved") : t("studio.save");
  return (
    <div className="card-workspace mobile-studio-shell flex h-full min-h-0 w-full flex-col overflow-hidden overscroll-none bg-background">
      <header className="studio-masthead">
        <div className="studio-masthead__row">
          <BackButton
            type="button"
            onClick={() => {
              saveMobileLayout(serverWorldId, layout);
              navigateBackSafely(
                router.history,
                serverWorldId ? `/app/library?worldId=${encodeURIComponent(serverWorldId)}` : "/app/library",
              );
            }}
            className="studio-masthead__back"
            title={t("common:action.back", { defaultValue: "Back" })}
          />

          <div className="studio-masthead__identity">
            <div className="studio-masthead__name">
              <h1>{worldDraft.name || t("shell.untitledWorld")}</h1>
              {!readOnlyInspect && (
                <input
                  type="text"
                  aria-label={t("shell.namePlaceholder")}
                  value={worldDraft.name}
                  onChange={(event) => setField("name", event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
                  }}
                  placeholder={t("shell.namePlaceholder")}
                />
              )}
            </div>
            {variants.length >= 2 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full text-[11px] font-medium text-muted-foreground"
                  >
                    <span className="truncate">
                      {variantLabel || variants.find((variant) => variant.id === serverWorldId)?.variantLabel || t("studio.variant")}
                    </span>
                    {variantsLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  {variants.map((variant) => {
                    const isActive = variant.id === serverWorldId;
                    const sameLangCount = variants.filter((x) => (x.language ?? "") === (variant.language ?? "")).length;
                    const showStar = variant.isPrimaryVariant && sameLangCount >= 2;
                    // Show 设为主 for any same-language 副 (discoverable); a draft one
                    // is muted + guides to publish first.
                    const canPromote = !readOnlyInspect && variant.isPrimaryVariant === false && sameLangCount >= 2;
                    const promoteReady = canPromote && variant.status === "published";
                    return (
                      <DropdownMenuItem
                        key={variant.id}
                        onClick={() => handleVariantSwitch(variant.id)}
                        disabled={isActive || saving}
                        className={cn("flex items-center gap-2 text-xs", isActive && "bg-primary/10")}
                      >
                        <span className="min-w-0 flex-1 truncate">{variant.variantLabel || variant.name}</span>
                        {showStar && <Star className="h-3.5 w-3.5 shrink-0 fill-[#C9A25E] text-gold" aria-label={t("variantBar.primaryBadge", "主")} />}
                        {/* Only a published version can be promoted. The button
                            stays visible but disabled, labelled "(publish
                            first)", so the reason sits on the control. */}
                        {canPromote && (
                          <button
                            type="button"
                            disabled={!promoteReady}
                            onClick={(e) => {
                              e.stopPropagation();
                              void useEditorStore.getState().setPrimary(variant.id);
                            }}
                            title={promoteReady ? t("variantBar.setPrimary", "Set as primary") : t("variantBar.setPrimaryDraft", "Set as primary (publish first)")}
                            className={cn(
                              "shrink-0 rounded-full p-1 transition-colors",
                              promoteReady
                                ? "text-muted-foreground/60 active:bg-gold/15 active:text-gold"
                                : "cursor-not-allowed text-muted-foreground/30",
                            )}
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isActive && <Check className="h-3.5 w-3.5 text-primary" />}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {!readOnlyInspect && (
            <>
              <button
                type="button"
                className="studio-masthead__action"
                onClick={() => openTab(isPlaytest ? lastEditor.current : "playtest")}
                aria-label={previewLabel}
                title={previewLabel}
              >
                {isPlaytest ? <Pencil /> : <Play />}
                <span>{previewLabel}</span>
              </button>
              <button
                type="button"
                className="studio-masthead__action studio-masthead__save"
                onClick={handleSave}
                disabled={saving || !isDirty}
                aria-label={saveLabel}
                title={saveLabel}
              >
                {saving ? <Loader2 className="animate-spin" /> : isSaved ? <Check /> : <Save />}
                <span>{saveLabel}</span>
              </button>
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="studio-masthead__action"
                aria-label={t("studio.moreActions")}
                title={t("studio.moreActions")}
              >
                <Ellipsis />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={8} className="studio-masthead__menu">
              {!readOnlyInspect && (
                <>
                  <DropdownMenuItem disabled={!canUndo} onSelect={undo}>
                    <Undo2 />{t("studio.undo")}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!canRedo} onSelect={redo}>
                    <Redo2 />{t("studio.redo")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={openSingleWorkspace} className="gap-2 text-xs">
                <Maximize2 className="h-3.5 w-3.5 text-muted-foreground" />
                {t("studio.mobile.singleWorkspaceAction")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={openSplitWorkspace} className="gap-2 text-xs">
                <Layers2 className="h-3.5 w-3.5 text-muted-foreground" />
                {t("studio.mobile.splitWorkspaceAction")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={resetSplit} className="gap-2 text-xs">
                <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                {t("studio.mobile.resetSplit")}
              </DropdownMenuItem>
              {!readOnlyInspect && features.bundles && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setShowImportModal(true)} className="gap-2 text-xs">
                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                    {t("studio.importBundle")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setShowBundleCreator(true)} className="gap-2 text-xs">
                    <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                    {t("studio.exportBundle")}
                  </DropdownMenuItem>
                </>
              )}
              {!readOnlyInspect && !features.publishing && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{t("shell.exportCard", { defaultValue: "Export card" })}</DropdownMenuLabel>
                  {exportOptions}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {!readOnlyInspect && features.publishing && (
            <ReviewStateControl onPublish={handlePublishClick} size="sm" disabled={saving || !serverWorldId} />
          )}
        </div>

        {!readOnlyInspect && !features.publishing && (
          <LocalPublicationControl updateOnly size="sm" className="mt-2 w-full justify-center" />
        )}

        {/* Marketplace CTA — slim primary-tinted row mirrors the simple editor's
            "browse community bundles" card. Hidden once marketplace is the
            active panel so the row doesn't shout at users already there. */}
        {!readOnlyInspect && features.bundles && activePanel !== "marketplace" && topPanel !== "marketplace" && bottomPanel !== "marketplace" && (
          <button
            type="button"
            onClick={openMarketplace}
            className="mt-2 flex w-full items-center gap-2 rounded-xl border border-primary/30 bg-primary/[0.08] px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/[0.15]"
          >
            <Package className="h-3.5 w-3.5 shrink-0" />
            <span className="flex-1 truncate text-left">{t("studio.panels.marketplace")}</span>
            <span className="hidden truncate text-[10px] font-normal text-primary/70 min-[360px]:inline">
              {t("studio.openMarketplace")}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-primary/70" />
          </button>
        )}

      </header>

      <LockedEditorFields locked={editingLocked || guestMode} showNotice={editingLocked}>
      <nav aria-label="Card workspace" className="card-tabs">
        <button aria-pressed={!catalogOpen && activePanel === "narratives"} onClick={() => openTab("narratives")}><WorkspaceIcon name="narratives" />{label("narratives")}</button>
        {pinned.filter(id => canBrowsePanel(id) && !["narratives","first-message","chapters","routes","endings"].includes(id)).map(id => <span className="inline-flex shrink-0" key={id}>
          <button aria-pressed={!catalogOpen && activePanel === id} onClick={() => openTab(id)}><WorkspaceIcon name={workspaceGroup(id)} />{label(id)}</button>
          <button className="card-tab-close" aria-label={`Close ${label(id)}`} title={`Close ${label(id)}`} onClick={() => closeTab(id)}><WorkspaceIcon name="close" size={14}/></button>
        </span>)}
        <button aria-pressed={catalogOpen} onClick={() => setCatalogOpen(open => !open)}><WorkspaceIcon name="panels" />Panels</button>
      </nav>
      <div ref={splitContainerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {!catalogOpen && workspaceMode === "single" && activePanel === "playtest" && <main className="card-panel">
          <PlaytestPanel isActive openDirectInWorkspace={openDirectInWorkspace} openPreflightEditor={(destination, entityId) => {
            openTab(destination);
            if (destination === "lorebook" && entityId && worldDraft.entries.some(entry => entry.id === entityId)) {
              setSearch("");
              setEntryId(entityId);
              useStudioStore.getState().setSelectedElement(entityId, "entry");
            }
          }}/>
        </main>}
        {catalogOpen ? <section className="card-catalog">
          {groups.map(group => <section key={group.labelKey}><h2>{t(group.labelKey as never)}</h2>
            <div className="card-catalog-options">
              {group.items.map(item => <button type="button" key={item.id} onClick={() => openTab(item.id)}><WorkspaceIcon name={item.id} />{t(item.labelKey as never)}</button>)}
            </div>
          </section>)}
        </section> : workspaceMode === "review" && reviewPayload ? (
          <MobileReviewFrame
            review={reviewPayload}
            loading={reviewLoading}
            onBackToAgent={openAgentWorkspace}
            onOpenSplit={openSplitWorkspace}
          />
        ) : workspaceMode === "single" ? (
          <>
            {activePanel === "lorebook" && <aside className={cn("card-lore", activePanel === "lorebook" && !entryId && !manageLore && "card-lore-mobile")}>
              <h2>Lorebook <small>{lore.length}</small></h2>
              <button type="button" aria-pressed={manageLore} onClick={() => {openTab("lorebook"); setManageLore(true); useStudioStore.getState().setSelectedElement(null);}}>Manage entries</button>
              <input type="search" placeholder="Find an entry…" aria-label="Find a lorebook entry" value={search} onChange={e => setSearch(e.target.value)}/>
              {[...new Set(lore.map(e => e.role))].map(role => {
                const matches = lore.filter(e => e.role === role && e.name.toLowerCase().includes(search.toLowerCase()));
                return matches.length > 0 && <section key={role}><h3>{role}</h3>{matches.map(e => <button key={e.id} type="button" aria-pressed={!manageLore && entryId === e.id} onClick={() => {setEntryId(e.id); openTab("lorebook"); useStudioStore.getState().setSelectedElement(e.id, "entry");}}>
                  {role === "character" && e.portrait && <Avatar aria-hidden="true" className="mr-2 inline-flex h-7 w-7 align-middle">
                    <PortraitImage src={resolveImageUrl(e.portrait)} alt="" draggable={false} className="h-full w-full object-cover" />
                    <AvatarFallback>{e.name.trim().slice(0, 1)}</AvatarFallback>
                  </Avatar>}
                  {e.name}
                </button>)}</section>;
              })}
            </aside>}
            {activePanel !== "ai-chat" && activePanel !== "playtest" && <main className="card-panel" key={activePanel}>
              {activePanel === "lorebook" ? (manageLore ? <EntriesSection compact mobileListMode/> : entryId ? <EntriesSection key={entryId} initialEntryId={entryId} onEntrySelect={id => setEntryId(id ?? undefined)}/> : <p className="card-entry-prompt">Select a lorebook entry.</p>) : activePanel === "narratives" ? (
                <div className="card-tab-sheet card-narratives-sheet"><MobilePanelRenderer panelId="narratives" narrativeView={layout.narrativeViews.active}
                  onNarrativeViewChange={view => updateNarrativeView("active", view)} /></div>
              ) : TabSection ? <div className="card-tab-sheet"><TabSection/></div> : <MobilePanelRenderer panelId={activePanel}/>}
            </main>}
          </>
        ) : focusedPanel ? (
          <MobilePaneFrame
            pane={focusedPane ?? "top"}
            panelId={focusedPanel}
            narrativeView={layout.narrativeViews[focusedPane ?? "top"]}
            onNarrativeViewChange={view => updateNarrativeView(focusedPane ?? "top", view)}
            focused
            onPickPanel={setPickerPane}
            onFocus={() => setFocusedPane(null)}
          />
        ) : (
          <div
            className="grid h-full min-h-0 gap-0"
            style={{
              gridTemplateRows: `${layout.splitPercent}% 28px minmax(0, 1fr)`,
            }}
          >
            <MobilePaneFrame
              pane="top"
              panelId={topPanel}
              narrativeView={layout.narrativeViews.top}
              onNarrativeViewChange={view => updateNarrativeView("top", view)}
              focused={false}
              onPickPanel={setPickerPane}
              onFocus={setFocusedPane}
            />
            <button
              type="button"
              className="flex touch-none items-center justify-center text-muted-foreground/70"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onDoubleClick={resetSplit}
              aria-label={t("studio.mobile.resizeHandle")}
            >
              <span className="flex h-5 w-24 items-center justify-center rounded-full border border-border/60 bg-muted/70 shadow-sm">
                <GripHorizontal className="h-4 w-4" />
              </span>
            </button>
            <MobilePaneFrame
              pane="bottom"
              panelId={bottomPanel}
              narrativeView={layout.narrativeViews.bottom}
              onNarrativeViewChange={view => updateNarrativeView("bottom", view)}
              focused={false}
              onPickPanel={setPickerPane}
              onFocus={setFocusedPane}
            />
          </div>
        )}
      </div>

      </LockedEditorFields>
      {!readOnlyInspect && serverWorldId && <FloatingLittleIdot key={serverWorldId} open={agentOpen} onOpenChange={setAgentOpen}/>}

      <MobilePanelPicker
        open={pickerPane !== null}
        pane={pickerPane}
        currentPanel={pickerCurrentPanel}
        readOnly={readOnlyInspect}
        onClose={() => setPickerPane(null)}
        onSelect={selectPanelForPicker}
      />

      {!readOnlyInspect && showBundleCreator && (
        <BundleCreator onClose={() => setShowBundleCreator(false)} />
      )}
      <Suspense fallback={null}>
        {!readOnlyInspect && showImportModal && (
          <ImportBundleModal
            onClose={() => setShowImportModal(false)}
            onImportBundle={(bundle) => {
              setShowImportModal(false);
              setImportingBundle(bundle);
            }}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        {!readOnlyInspect && showPublishModal && serverWorldId && (
          <WorldPublishModal
            initialWorldId={serverWorldId}
            onClose={() => setShowPublishModal(false)}
            onPublished={() => {
              useEditorStore.setState({ worldIsPublished: true });
              useEditorStore.getState().refreshWorldStatus();
              useWorldsStore.getState().invalidate();
              useWorldsStore.getState().fetchWorlds();
            }}
          />
        )}
      </Suspense>
      {!readOnlyInspect && importingBundle && (
        <BundleImporter
          bundle={importingBundle}
          onClose={() => setImportingBundle(null)}
        />
      )}
    </div>
  );
}
