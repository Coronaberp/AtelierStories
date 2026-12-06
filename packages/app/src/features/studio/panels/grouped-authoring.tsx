import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor";
import { useStudioStore } from "@/stores/studio";
import { editableBehaviors } from "@/features/editor/lib/editable-behaviors";
import { isVnInterface } from "@/features/editor/lib/vn-assets";
import { AudioSection } from "@/features/editor/sections/audio";
import { BehaviorsSection } from "@/features/editor/sections/behaviors-section";
import { CharacterShowcaseSection } from "@/features/editor/sections/character-showcase";
import { ComponentsSection } from "@/features/editor/sections/components";
import { OverviewSection } from "@/features/editor/sections/overview";
import { VariablesSection } from "@/features/editor/sections/variables";
import { VnBackgroundsSection, VnSpritesSection } from "@/features/editor/sections/visual-novel";
import { indexMechanicsReferences, type MechanicsReference } from "./mechanics-references";

const mechanicsTabs = ["variables", "rules"] as const;
const presentationTabs = ["components", "audio", "vn-sprites", "vn-backgrounds"] as const;
const detailsTabs = ["overview", "character-showcase"] as const;
export type MechanicsTab = (typeof mechanicsTabs)[number];
export type PresentationTab = (typeof presentationTabs)[number];
export type CardDetailsTab = (typeof detailsTabs)[number];
type AuthoringTab = MechanicsTab | PresentationTab | CardDetailsTab;

const labels = {
  variables: "sections.variables",
  rules: "sections.behaviors",
  components: "sections.customUI",
  audio: "sections.audio",
  "vn-sprites": "sections.vnSprites",
  "vn-backgrounds": "sections.vnBackgrounds",
  overview: "sections.overview",
  "character-showcase": "sections.characterShowcase",
} as const satisfies Record<AuthoringTab, string>;

type GroupProps<T> = {
  tab?: T;
  onTabChange?: (tab: T) => void;
  mobileListMode?: boolean;
  reportStudioContext?: boolean;
};

function useGroupedTab<T extends AuthoringTab>(first: T, controlled?: T, onChange?: (tab: T) => void) {
  const [local, setLocal] = useState(first);
  return {
    tab: controlled ?? local,
    select: (tab: T) => {
      if (controlled === undefined) setLocal(tab);
      onChange?.(tab);
    },
  };
}

function useStudioContext(panel: AuthoringTab, report: boolean, id?: string | null, type?: "variable" | "reaction") {
  useEffect(() => {
    if (!report) return;
    const studio = useStudioStore.getState();
    studio.setActivePanel(panel);
    studio.setSelectedElement(id ?? null, id ? type : null);
    return () => {
      const current = useStudioStore.getState();
      if (current.activePanel === panel && current.selectedElementId === id) current.setSelectedElement(null);
    };
  }, [panel, report, id, type]);
}

function AuthoringGroup<Tab extends AuthoringTab>({
  label, tabs, active, onSelect, children,
}: { label: string; tabs: readonly Tab[]; active: Tab; onSelect: (tab: Tab) => void; children: ReactNode }) {
  const { t } = useTranslation("editor");
  return (
    <section aria-label={label} className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-background">
      {tabs.length > 1 && (
        <nav aria-label={label} className="flex shrink-0 flex-wrap items-stretch gap-x-1 border-b border-border bg-card px-2 sm:px-4">
          {tabs.map(tab => (
            <button key={tab} type="button" aria-current={tab === active ? "page" : undefined} onClick={() => onSelect(tab)}
              className={cn(
                "min-h-11 border-b-2 px-2.5 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-3",
                tab === active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
              )}>
              {t(labels[tab])}
            </button>
          ))}
        </nav>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
    </section>
  );
}

type DependencyLink = {
  id: string;
  name: string;
  enabled?: boolean;
  reference: MechanicsReference;
};

function DependencyLinks({ title, empty, links, onOpen }: {
  title: string;
  empty: string;
  links: DependencyLink[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation("editor");
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? links : links.slice(0, 5);
  return (
    <section aria-label={title} className="mb-6 max-w-3xl rounded-lg border border-border bg-background/50 px-3 py-2.5 sm:px-4">
      <h3 className="text-xs font-semibold text-foreground">{title}</h3>
      {links.length ? (
        <ul className="mt-1 divide-y divide-border/70">
          {shown.map(({ id, name, enabled, reference }) => (
            <li key={id}>
              <button type="button" data-editor-control="browse" onClick={() => onOpen(id)}
                className="group flex min-h-11 w-full items-center gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="min-w-0 flex-1 py-1">
                  <span className="block break-words text-xs font-medium text-foreground group-hover:text-primary">
                    {name}
                    {enabled === false && <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">{t("authoringGroups.disabled")}</span>}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {reference.reasons.map(reason => t(`authoringGroups.reference.${reason}`)).join(", ")}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                  {reference.reads && reference.writes ? t("authoringGroups.readsAndWrites")
                    : reference.reads ? t("authoringGroups.reads") : t("authoringGroups.writes")}
                </span>
                <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="py-1.5 text-xs text-muted-foreground">{empty}</p>}
      {links.length > 5 && (
        <button type="button" data-editor-control="browse" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
          className="mt-1 min-h-8 rounded-sm px-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {expanded ? t("authoringGroups.showFewer") : t("authoringGroups.showMore", { count: links.length - 5 })}
        </button>
      )}
    </section>
  );
}

export function MechanicsPanel({ tab: controlled, onTabChange, mobileListMode, reportStudioContext = true }: GroupProps<MechanicsTab> = {}) {
  const { t } = useTranslation("editor");
  const { tab, select } = useGroupedTab("variables", controlled, onTabChange);
  const variables = useEditorStore(store => store.worldDraft.variables);
  const rules = useEditorStore(store => store.worldDraft.rules);
  const reactions = useEditorStore(store => store.worldDraft.reactions);
  const [variableId, setVariableId] = useState<string | null>();
  const [behaviorId, setBehaviorId] = useState<string | null>();
  const behaviors = useMemo(() => editableBehaviors({ rules, reactions }), [rules, reactions]);
  const references = useMemo(() => indexMechanicsReferences(variables, behaviors), [variables, behaviors]);
  const variableById = useMemo(() => new Map(variables.filter(variable => !variable.internal).map(variable => [variable.id, variable])), [variables]);
  const behaviorById = useMemo(() => new Map(behaviors.map(behavior => [behavior.id, behavior])), [behaviors]);
  useStudioContext(tab, reportStudioContext, tab === "variables" ? variableId : behaviorId, tab === "variables" ? "variable" : "reaction");

  const openBehavior = (id: string) => {
    setBehaviorId(id);
    select("rules");
  };
  const openVariable = (id: string) => {
    setVariableId(id);
    select("variables");
  };

  return (
    <AuthoringGroup label={t("sections.mechanics")} tabs={mechanicsTabs} active={tab} onSelect={select}>
      {tab === "variables" ? (
        <VariablesSection compact searchable listLabel={t("authoringGroups.variableList")} mobileListMode={mobileListMode}
          initialVariableId={variableId} onVariableSelect={setVariableId}
          renderDependencyLinks={variable => (
            <DependencyLinks key={variable.id} title={t("authoringGroups.behaviorLinks")} empty={t("authoringGroups.emptyBehaviors")}
              onOpen={openBehavior} links={(references.byVariable.get(variable.id) ?? []).flatMap(reference => {
                const behavior = behaviorById.get(reference.behaviorId);
                return behavior ? [{ id: behavior.id, name: behavior.name || behavior.id, enabled: behavior.enabled, reference }] : [];
              })} />
          )} />
      ) : (
        <BehaviorsSection compact mobileListMode={mobileListMode}
          initialBehaviorId={behaviorId} onBehaviorSelect={setBehaviorId}
          renderDependencyLinks={behavior => (
            <DependencyLinks key={behavior.id} title={t("authoringGroups.variableLinks")} empty={t("authoringGroups.emptyVariables")}
              onOpen={openVariable} links={(references.byBehavior.get(behavior.id) ?? []).flatMap(reference => {
                const variable = variableById.get(reference.variableId);
                return variable ? [{ id: variable.id, name: variable.name || variable.id, reference }] : [];
              }).sort((a, b) => Number(b.id === variableId) - Number(a.id === variableId))} />
          )} />
      )}
    </AuthoringGroup>
  );
}

export function PresentationPanel({ tab: controlled, onTabChange, mobileListMode, reportStudioContext = true }: GroupProps<PresentationTab> = {}) {
  const { t } = useTranslation("editor");
  const useVn = useEditorStore(store => isVnInterface(store.worldDraft.rootComponent));
  const { tab, select } = useGroupedTab("components", controlled, onTabChange);
  const tabs = useVn ? presentationTabs : presentationTabs.slice(0, 2);
  const active = tabs.includes(tab) ? tab : "components";
  useStudioContext(active, reportStudioContext);
  return (
    <AuthoringGroup label={t("sections.presentation")} tabs={tabs} active={active} onSelect={select}>
      {active === "audio" ? <AudioSection compact mobileListMode={mobileListMode} /> : (
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {active === "vn-sprites" ? <VnSpritesSection /> : active === "vn-backgrounds" ? <VnBackgroundsSection /> : <ComponentsSection />}
        </div>
      )}
    </AuthoringGroup>
  );
}

export function CardDetailsPanel({ tab: controlled, onTabChange, reportStudioContext = true }: GroupProps<CardDetailsTab> = {}) {
  const { t } = useTranslation("editor");
  const showOverview = useEditorStore(store => store.variants.find(variant => variant.id === store.serverWorldId)?.isPrimaryVariant !== false);
  const { tab, select } = useGroupedTab("overview", controlled, onTabChange);
  const active = showOverview ? tab : "character-showcase";
  useStudioContext(active, reportStudioContext);
  return (
    <AuthoringGroup label={t("sections.cardDetails")} tabs={showOverview ? detailsTabs : ["character-showcase"]} active={active} onSelect={select}>
      {active === "overview" ? <OverviewSection /> : <CharacterShowcaseSection />}
    </AuthoringGroup>
  );
}
