import { BackButton } from "@/components/ui/back-button";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpToLine,
  BookOpen,
  ChevronRight,
  Flag,
  GitBranch,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { getStoryValidationIssues, type WorldDefinition } from "@yumina/engine";
import { resolveImageUrl } from "@/lib/asset-url";
import { useEditorStore } from "@/stores/editor";
import { useStudioStore } from "@/stores/studio";
import { FirstMessageSection } from "./first-message";
import { addStoryChapter, ChaptersSection, deleteStoryChapter } from "./chapters";
import { addPersonaPreset, PersonasSection } from "./personas";
import { PersonaStatsSummary } from "./persona-starting-stats";
import { EditorDeleteControl } from "../components/editor-delete-control";
import { GreetingChatFrame, type GreetingPreviewControls } from "../components/greeting-preview";
import { addStoryRoute, deleteStoryRoute, RoutesEditor, StoryStructurePanel, StoryStructureSwitch } from "../components/story-structure-panel";
import "./narratives.css";

const types = {
  opening: { name: "Opening", plural: "Openings", icon: MessageCircle },
  persona: { name: "Persona", plural: "Personas", icon: UserRound },
  chapter: { name: "Chapter", plural: "Chapters", icon: BookOpen },
  route: { name: "Route", plural: "Routes", icon: GitBranch },
  ending: { name: "Ending", plural: "Endings", icon: Flag },
} as const;
type Kind = keyof typeof types;
type BeatKind = "chapter" | "route";
type DetailKind = Exclude<Kind, BeatKind>;
type StoryItem = { [K in Kind]: {
  id: string;
  kind: K;
  name: string;
  body: string;
  enabled: boolean;
} }[Kind];
type StoryBeat = Extract<StoryItem, { kind: BeatKind }>;
type Target = { kind: Kind; id?: string };
type DetailTarget = { kind: DetailKind; id?: string };

const outline = [
  { id: "opening", label: types.opening.plural },
  { id: "persona", label: types.persona.plural },
  { id: "story-flow", label: "Story flow" },
  { id: "ending", label: types.ending.plural },
] as const;

const beatStarts = {
  chapter: {
    label: "From a linked opening",
    shortLabel: "Opening-linked",
    description: "Set the timeline, lore and events for a playthrough that starts with one of these openings.",
  },
  route: {
    label: "When conditions match",
    shortLabel: "Condition-based",
    description: "Use story variables to activate guidance for the AI and make specific endings eligible.",
  },
} as const;
const beatKinds: BeatKind[] = ["chapter", "route"];

function isStoryBeat(item: StoryItem): item is StoryBeat {
  return item.kind === "chapter" || item.kind === "route";
}

function Detail({
  target,
  onCreatePersona,
  onRemovePersona,
}: {
  target: DetailTarget;
  onCreatePersona: (id: string) => void;
  onRemovePersona: (id: string) => void;
}) {
  if (target.kind === "persona")
    return (
      <PersonasSection
        personaId={target.id}
        onOpen={onCreatePersona}
        onRemove={onRemovePersona}
      />
    );
  if (target.kind === "opening")
    return <FirstMessageSection initialId={target.id} compact />;
  return <StoryStructurePanel section="endings" initialId={target.id} storyBeat />;
}

function StoryLinks({ items, onOpen, title = "Connected in this card" }: {
  items: StoryItem[];
  onOpen: (item: StoryItem) => void;
  title?: string;
}) {
  if (!items.length) return null;
  return (
    <section className="narr-linked">
      <h3>{title}</h3>
      {items.map((item) => (
        <button type="button" key={item.kind + item.id} onClick={() => onOpen(item)}>
          {isStoryBeat(item) ? "Story beat" : types[item.kind].name} · {item.name}
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      ))}
    </section>
  );
}

function StoryBeatEditor({ item, world, locked, linked, onOpen }: {
  item: StoryBeat;
  world: WorldDefinition;
  locked: boolean;
  linked: StoryItem[];
  onOpen: (item: StoryItem) => void;
}) {
  const start = beatStarts[item.kind];
  const Icon = types[item.kind].icon;
  const route = item.kind === "route" ? world.routes?.find((candidate) => candidate.id === item.id) : undefined;
  const routeIssues = route ? getStoryValidationIssues(world).filter((issue) => issue.entityId === route.id) : [];
  return (
    <article className="narr-paper narr-beat-editor" data-story-beat={item.id}>
      <header>
        <div className="narr-meta"><Icon size={16} aria-hidden="true" />Story beat{!item.enabled && " · Disabled"}</div>
        <h2>{item.name}</h2>
        <div className="narr-beat-start">
          <div>
            <h3>How this beat starts</h3>
            <p><strong>{start.label}</strong> {start.description}</p>
          </div>
          <EditorDeleteControl disabled={locked} onClick={() => item.kind === "chapter" ? deleteStoryChapter(item.id) : deleteStoryRoute(item.id)} className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"><Trash2 size={15} />Delete story beat</EditorDeleteControl>
        </div>
      </header>
      {route ? (
        <div className="min-w-0 space-y-6">
          {routeIssues.length > 0 && <div role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-400">
            {routeIssues.map((issue, index) => <p key={index}>{issue.message}</p>)}
          </div>}
          <RoutesEditor route={route} variables={world.variables} disabled={locked} storyBeat />
          <StoryStructureSwitch disabled={locked} storyBeat />
        </div>
      ) : <ChaptersSection initialId={item.id} storyBeat />}
      <StoryLinks items={linked.filter((link) => link.kind !== "chapter")} onOpen={onOpen} title={route ? "Linked endings" : "Open linked openings"} />
      <StoryLinks items={linked.filter((link) => link.kind === "chapter")} onOpen={onOpen} title="Legacy chapter links" />
    </article>
  );
}

interface NarrativesProps {
  initialView?: "personas";
  onViewChange?: (view: "personas" | undefined) => void;
}

export function NarrativesSection({
  initialView,
  onViewChange,
}: NarrativesProps = {}) {
  const { t } = useTranslation("editor");
  const world = useEditorStore((s) => s.worldDraft);
  const locked = useEditorStore(
    (s) => s.readOnlyInspect || s.editingLocked || s.guestMode,
  );
  const [selection, select] = useState<Target | null>(null);
  const [editing, setEditing] = useState<DetailTarget | null>(null);
  const [localView, setLocalView] = useState(initialView);
  const view = onViewChange ? initialView : localView;
  const detail: DetailTarget | null =
    editing ?? (view === "personas" ? { kind: "persona" } : null);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [choosingBeat, setChoosingBeat] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [previewControls, setPreviewControls] = useState<GreetingPreviewControls | null>(null);
  const outlineId = useId();
  const openingPreviewId = useId();
  const beatChooserTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (choosingBeat) beatChooserTitle.current?.focus();
  }, [choosingBeat]);
  const chapters = world.chapters ?? [];
  const routes = world.routes ?? [];
  const endings = world.endings ?? [];
  const personas = world.personaPresets ?? [];
  const items: StoryItem[] = [
    ...world.entries
      .filter((e) => e.role === "greeting")
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((e) => ({
        kind: "opening" as const,
        id: e.id,
        name: e.name,
        body: e.content,
        enabled: e.enabled !== false,
      })),
    ...personas.map((p) => ({
      kind: "persona" as const,
      id: p.id,
      name: p.name.trim() || "Unnamed persona",
      body: "",
      enabled: true,
    })),
    ...chapters.map((c) => ({
      kind: "chapter" as const,
      id: c.id,
      name: c.name.trim() || "Untitled story beat",
      body: c.description ?? "",
      enabled: c.enabled !== false,
    })),
    ...routes.map((r) => ({
      kind: "route" as const,
      id: r.id,
      name: r.name.trim() || "Untitled story beat",
      body: r.guidance ?? "",
      enabled: r.enabled !== false,
    })),
    ...endings.map((e) => ({
      kind: "ending" as const,
      id: e.id,
      name: e.name,
      body: e.prose || e.guidance || e.outcome || "",
      enabled: e.enabled !== false,
    })),
  ];
  const selected =
    items.find((x) => x.id === selection?.id && x.kind === selection.kind) ??
    items[0];
  const query = search.toLowerCase().trim();
  const matches = items.filter((item) => {
    const keywords = isStoryBeat(item)
      ? `${item.body} story flow story beat ${beatStarts[item.kind].label}`
      : "";
    return `${item.name} ${types[item.kind].name} ${types[item.kind].plural} ${keywords}`.toLowerCase().includes(query);
  });
  const linked = items.filter((item) => {
    if (selected?.kind === "chapter") {
      const chapter = chapters.find((candidate) => candidate.id === selected.id);
      if (item.kind === "opening") return chapter?.greetingIds.includes(item.id);
      if (item.kind === "chapter" && item.id !== selected.id) {
        return chapter?.nextChapterIds.includes(item.id) || chapters.find((candidate) => candidate.id === item.id)?.nextChapterIds.includes(selected.id);
      }
    }
    if (selected?.kind === "opening" && item.kind === "chapter") return chapters.find((chapter) => chapter.id === item.id)?.greetingIds.includes(selected.id);
    if (selected?.kind === "route" && item.kind === "ending") return endings.find((ending) => ending.id === item.id)?.routeIds.includes(selected.id);
    if (selected?.kind === "ending" && item.kind === "route") return endings.find((ending) => ending.id === selected.id)?.routeIds.includes(item.id);
    return false;
  });
  const persona =
    selected?.kind === "persona"
      ? personas.find((p) => p.id === selected.id)
      : undefined;
  const opening = selected?.kind === "opening"
    ? world.entries.find((entry) => entry.role === "greeting" && entry.id === selected.id)
    : undefined;
  const context = detail || (choosingBeat ? undefined : selected);
  const selectedId = context?.id;
  const selectedType = selectedId
    ? context?.kind === "opening"
      ? "entry"
      : context?.kind
    : null;
  useEffect(() => {
    useStudioStore.setState({
      activePanel: "narratives",
      selectedElementId: selectedId ?? null,
      selectedElementType: selectedType ?? null,
    });
    return () => {
      if (useStudioStore.getState().selectedElementId === selectedId)
        useStudioStore.setState({
          selectedElementId: null,
          selectedElementType: null,
        });
    };
  }, [selectedId, selectedType]);
  function open(target: Target) {
    select(target);
    setEditing(null);
    setAdding(false);
    setChoosingBeat(false);
    setOutlineOpen(false);
  }
  function changeView(next: "personas" | undefined) {
    setLocalView(next);
    onViewChange?.(next);
  }
  function manage(kind: DetailKind) {
    setAdding(false);
    setChoosingBeat(false);
    if (kind === "persona") {
      changeView("personas");
    } else {
      setEditing({ kind });
    }
  }
  function chooseBeat() {
    setAdding(false);
    setOutlineOpen(false);
    setChoosingBeat(true);
  }
  function createBeat(kind: BeatKind) {
    const id = kind === "chapter" ? addStoryChapter("New story beat") : addStoryRoute("New story beat");
    if (!id) return;
    setSearch("");
    open({ kind, id });
  }
  function editPersona(id: string) {
    const target = { kind: "persona", id } as const;
    open(target);
    setEditing(target);
  }
  function closeDetail() {
    setEditing(null);
    setAdding(false);
    if (view === "personas") changeView(undefined);
  }
  // Use the native sections for creation, ordering, conditions, and validation.
  if (detail)
    return (
      <section className="narratives-detail">
        <BackButton onClick={closeDetail}>Narratives</BackButton>
        <fieldset
          disabled={locked && detail.kind !== "persona" && detail.kind !== "opening"}
          className="narr-fields"
          key={detail.kind + (detail.id ?? "")}
        >
          <Detail
            target={detail}
            onCreatePersona={editPersona}
            onRemovePersona={(id) => {
              if (detail.id === id) closeDetail();
            }}
          />
        </fieldset>
      </section>
    );
  return (
    <section className="narratives" aria-label="Narratives">
      <button
        type="button"
        className="narr-mobile-outline"
        aria-expanded={outlineOpen}
        aria-controls={outlineId}
        onClick={() => setOutlineOpen(!outlineOpen)}
      >
        <BookOpen size={16} /> Story outline <ChevronRight size={15} />
      </button>
      <aside
        id={outlineId}
        className={"narr-outline" + (outlineOpen ? " is-open" : "")}
      >
        <div className="narr-head">
          <h1>Narratives</h1>
          {!locked && (
            <button
              className="narr-icon"
              title="Manage narrative elements"
              aria-label="Manage narrative elements"
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
            >
              <Plus size={19} />
            </button>
          )}
        </div>
        {adding && (
          <div className="narr-add">
            {outline.map(({ id, label }) => (
              <button type="button" key={id} onClick={id === "story-flow" ? chooseBeat : () => manage(id)}>
                {id === "story-flow" ? "Add story beat" : `Manage ${label.toLowerCase()}`}
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <label className="narr-search">
          <Search size={15} />
          <input
            aria-label="Search narratives"
            type="search"
            placeholder="Find in outline…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <nav aria-label="Story outline">
          {outline.map(({ id, label }) => {
            const group = id === "story-flow" ? matches.filter(isStoryBeat) : matches.filter((item) => item.kind === id);
            if (query && !group.length) return null;
            return (
              <section key={id} aria-label={label}>
                <h2>
                  {label}
                  <span>{group.length}</span>
                </h2>
                {group.map((item) => {
                  const Icon = types[item.kind].icon;
                  return (
                    <button type="button" key={item.kind + item.id} className={isStoryBeat(item) ? "narr-beat-row" : undefined} aria-pressed={!choosingBeat && item === selected} onClick={() => open(item)}>
                      {isStoryBeat(item) ? <>
                        <Icon size={15} aria-hidden="true" />
                        <span>{item.name}<small>{beatStarts[item.kind].shortLabel}{!item.enabled && " · Disabled"}</small></span>
                      </> : item.name}
                    </button>
                  );
                })}
                {!locked &&
                  (id === "story-flow" ? !adding : id === "persona" ? personas.length < 50 : !group.length) && (
                    <button
                      type="button"
                      className="narr-new"
                      onClick={() => {
                        if (id === "story-flow") {
                          chooseBeat();
                        } else if (id === "persona") {
                          const id = addPersonaPreset();
                          if (id) editPersona(id);
                        } else {
                          setChoosingBeat(false);
                          setEditing({ kind: id });
                        }
                      }}
                    >
                      <Plus size={13} aria-hidden="true" />
                      {id === "story-flow" ? "Add story beat" : `Add ${types[id].name.toLowerCase()}`}
                    </button>
                  )}
              </section>
            );
          })}
          {query && !matches.length && (
            <p className="narr-empty">No matching elements.</p>
          )}
        </nav>
      </aside>
      {choosingBeat && !locked ? (
        <div className="narr-reader">
          <section className="narr-paper" aria-label="Add story beat">
            <header><h2 ref={beatChooserTitle} tabIndex={-1}>How does this beat start?</h2></header>
            <div className="narr-beat-options">
              {beatKinds.map((kind) => {
                const Icon = types[kind].icon;
                return <button type="button" key={kind} className="narr-beat-choice" onClick={() => createBeat(kind)}>
                  <Icon size={20} aria-hidden="true" />
                  <span><strong>{beatStarts[kind].label}</strong><small>{beatStarts[kind].description}</small></span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>;
              })}
              <button type="button" className="narr-edit" onClick={() => { setChoosingBeat(false); setOutlineOpen(true); }}>Cancel</button>
            </div>
          </section>
        </div>
      ) : selected && isStoryBeat(selected) ? (
        <div className="narr-reader" key={selected.kind + selected.id}>
          <StoryBeatEditor item={selected} world={world} locked={locked} linked={linked} onOpen={open} />
        </div>
      ) : selected ? (
        <div className={opening ? "narr-reader narr-opening" : "narr-reader"} key={selected.kind + selected.id}>
          <article className="narr-paper">
            <header>
              <div className="narr-meta">
                {(() => {
                  const Icon = types[selected.kind].icon;
                  return <Icon size={15} />;
                })()}
                {types[selected.kind].name}
                {!selected.enabled && " · Disabled"}
              </div>
              {persona?.avatarUrl && (
                <img
                  className="narr-persona-avatar"
                  src={resolveImageUrl(persona.avatarUrl) ?? undefined}
                  alt=""
                />
              )}
              <h2>{selected.name}</h2>
              <div className={opening ? "narr-opening-actions" : undefined}>
                <button
                  type="button"
                  className="narr-edit"
                  onClick={() => setEditing(selected)}
                >
                  <Pencil size={14} />
                  {locked
                    ? "View settings"
                    : "Edit " + types[selected.kind].name.toLowerCase()}
                </button>
                {opening?.content.trim() && (
                  <>
                    <button
                      type="button"
                      className="narr-preview-jump"
                      aria-label={t("firstMessage.previewJumpTop")}
                      title={t("firstMessage.previewJumpTop")}
                      aria-controls={openingPreviewId}
                      disabled={!previewControls}
                      onClick={() => previewControls?.scrollTo("top")}
                    >
                      <ArrowUpToLine size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="narr-preview-jump"
                      aria-label={t("firstMessage.previewJumpBottom")}
                      title={t("firstMessage.previewJumpBottom")}
                      aria-controls={openingPreviewId}
                      disabled={!previewControls}
                      onClick={() => previewControls?.scrollTo("bottom")}
                    >
                      <ArrowDownToLine size={17} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </header>
            {opening ? (
              opening.content.trim() ? (
                <section id={openingPreviewId} className="narr-opening-preview" aria-label="Opening chat preview">
                  <GreetingChatFrame world={world} greeting={opening} controlsRef={setPreviewControls} />
                </section>
              ) : <p className="narr-empty">No text has been written here yet.</p>
            ) : persona ? (
              <>
                <dl className="narr-profile">
                  {(
                    [
                      ["Appearance", persona.appearance],
                      ["Personality", persona.personality],
                      ["Background", persona.backstory],
                    ] as const
                  ).map(
                    ([label, value]) =>
                      value?.trim() && (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ),
                  )}
                </dl>
                {Object.keys(persona.startingStats ?? {}).length > 0 && (
                  <section className="narr-profile-stats" aria-label="Starting stats">
                    <h3>Starting stats</h3>
                    <PersonaStatsSummary
                      persona={persona}
                      variables={world.variables}
                    />
                  </section>
                )}
              </>
            ) : (
              <div className="narr-prose">
                {(selected.body.split(/\s*\[CHOICES:/i, 1)[0] ?? "")
                  .trim()
                  .split(/\n\s*\n/)
                  .filter(Boolean)
                  .map((p, i) => (
                    <p key={i}>
                      {p
                        .split(/(\*[^*]+\*)/g)
                        .map((s, j) =>
                          s.startsWith("*") && s.endsWith("*") ? (
                            <em key={j}>{s.slice(1, -1)}</em>
                          ) : (
                            s
                          ),
                        )}
                    </p>
                  ))}
                {!selected.body && (
                  <p className="narr-empty">
                    No text has been written here yet.
                  </p>
                )}
              </div>
            )}
            <StoryLinks items={linked} onOpen={open} />
          </article>
        </div>
      ) : (
        <div className="narr-noitems">
          <BookOpen size={32} />
          <h2>Story outline</h2>
          <p>Add an opening to start writing this card.</p>
        </div>
      )}
    </section>
  );
}
