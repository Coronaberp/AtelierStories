import { EditorDeleteControl } from "@/features/editor/components/editor-delete-control";
import { Select } from "@/components/ui/select";
import { ColorPicker } from "@/components/ui/color-picker";
import { CardFormatTitle } from "@/components/card-format-title";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEditorStore } from "@/stores/editor";
import { DebouncedInput } from "./debounced-field";
import { StatusBuilder } from "./status-builder";
import { StatusDesignAssistant } from "./status-design-assistant";
import { StatusDesignImport } from "./status-design-import";
import { StatusPreviewValues } from "./status-preview-values";
import { authoredVariableChoices } from "../lib/variable-data";
import { statusPreviewValues } from "../lib/status-preview-values";
import { applyStatusDrop, statusBuilderSelection } from "../lib/status-builder";
import { StatusLayoutPreview } from "./status-layout-preview";
import { isVnInterface } from "../lib/vn-assets";
import { initialStatusConfig, installStatusSettings, readStatusConfig, STATUS_CONFIG_FILE } from "../lib/status-visualizations";
import { formatStatusCurrency, normalizeStatusCurrency, type StatusConfig, type StatusCurrency, type StatusField } from "../../../../../../interfaces/vn/status-data";
import { StatusView } from "../../../../sandbox/chat/vn-status-view.js";
import { statusSourceTemplates as templates } from "../lib/status-source-templates";

const inputClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary @md:text-sm";

function CurrencySettings({ value, onChange }: { value: StatusCurrency; onChange: (update: Partial<StatusCurrency>) => void }) {
  const [error, setError] = useState("");
  function rate(key: "middleValue" | "highValue", raw: string) {
    const next = Number(raw);
    if (!Number.isSafeInteger(next) || (key === "middleValue" ? next < 2 || next >= value.highValue :
      next <= value.middleValue || !!value.top && next >= value.top.value)) {
      setError("Enter whole exchange rates greater than the preceding denomination.");
      return;
    }
    setError("");
    onChange({ [key]: next });
  }
  return <section aria-label="Currency exchange rates" className="space-y-3 border-t border-border pt-4 @md:col-span-2">
    <h4 className="text-sm font-semibold">Denominations</h4>
    <p className="text-xs text-muted-foreground">The balance is stored in base units. Enter how many base units each higher denomination is worth.</p>
    <div className="grid min-w-0 gap-3 @md:grid-cols-2">
      <label className="space-y-1 text-xs text-muted-foreground">Base unit<DebouncedInput aria-label="Base unit" value={value.base} maxLength={32} onCommit={base => onChange({ base: base.trim() || value.base })} className={inputClass} /></label>
      <div className="flex items-end pb-2 text-sm text-muted-foreground">1 {value.base}</div>
      <label className="space-y-1 text-xs text-muted-foreground">Middle unit<DebouncedInput aria-label="Middle unit" value={value.middle} maxLength={32} onCommit={middle => onChange({ middle: middle.trim() || value.middle })} className={inputClass} /></label>
      <label className="space-y-1 text-xs text-muted-foreground">Base units per {value.middle}<DebouncedInput aria-label="Middle denomination rate" inputMode="numeric" value={String(value.middleValue)} onCommit={raw => rate("middleValue", raw)} className={inputClass} /></label>
      <label className="space-y-1 text-xs text-muted-foreground">High unit<DebouncedInput aria-label="High unit" value={value.high} maxLength={32} onCommit={high => onChange({ high: high.trim() || value.high })} className={inputClass} /></label>
      <label className="space-y-1 text-xs text-muted-foreground">Base units per {value.high}<DebouncedInput aria-label="High denomination rate" inputMode="numeric" value={String(value.highValue)} onCommit={raw => rate("highValue", raw)} className={inputClass} /></label>
      {value.top && <>
        <label className="space-y-1 text-xs text-muted-foreground">Top unit<DebouncedInput aria-label="Top unit" value={value.top.label} maxLength={32}
          onCommit={label => onChange({ top: { ...value.top!, label: label.trim() || value.top!.label } })} className={inputClass} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Base units per {value.top.label}<DebouncedInput aria-label="Top denomination rate" inputMode="numeric" value={String(value.top.value)}
          onCommit={raw => {
            const next = Number(raw);
            if (!Number.isSafeInteger(next) || next <= value.highValue) {
              setError("Enter a whole exchange rate greater than the preceding denomination.");
              return;
            }
            setError("");
            onChange({ top: { ...value.top!, value: next } });
          }} className={inputClass} /></label>
      </>}
    </div>
    {value.top ? <button type="button" className="text-sm text-muted-foreground hover:text-foreground"
      onClick={() => { setError(""); onChange({ top: undefined }); }}>Remove top denomination</button>
      : <button type="button" disabled={value.highValue >= Number.MAX_SAFE_INTEGER} className="text-sm text-primary disabled:opacity-60"
        onClick={() => onChange({ top: { label: "platinum", value: Math.min(Number.MAX_SAFE_INTEGER, value.highValue * 1000) } })}>Add denomination</button>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <p className="text-xs text-muted-foreground">Example <strong className="font-medium text-foreground">{formatStatusCurrency(value.middleValue + 1, value)}</strong></p>
  </section>;
}

export function VisualizationsPanel() {
  const { t } = useTranslation("editor");
  const root = useEditorStore(s => s.worldDraft.rootComponent);
  const worldId = useEditorStore(s => s.serverWorldId ?? s.worldDraft.id);
  const worldName = useEditorStore(s => s.worldDraft.name);
  const variables = useEditorStore(s => s.worldDraft.variables);
  const entries = useEditorStore(s => s.worldDraft.entries);
  const reactions = useEditorStore(s => s.worldDraft.reactions);
  const previewVariables = useMemo(()=>{
    const choices=authoredVariableChoices(reactions ?? []);
    return variables.map(variable=>variable.type === "string" && variable.enumValues === undefined && choices[variable.id] ? {...variable,enumValues:choices[variable.id]} : variable);
  },[variables,reactions]);
  const setSection = useEditorStore(s => s.setActiveSection);
  const readOnly = useEditorStore(s => s.readOnlyInspect || s.guestMode || s.editingLocked);
  const [error, setError] = useState("");
  const [pane, setPane] = useState<"build" | "preview">("build");
  const [selectedId, setSelectedId] = useState("");
  const [categorySelection, setCategorySelection] = useState({ id: "", revision: 0 });
  const previewScope = `${worldId}:${root?.id}`;
  const [previewState, setPreviewState] = useState<{ scope: string; overrides: Record<string, unknown> }>({ scope: "", overrides: {} });
  const previewOverrides = useMemo(() => previewState.scope === previewScope ? previewState.overrides : {}, [previewState, previewScope]);
  const visibleVariables = useMemo(() => variables.filter(variable => !variable.internal), [variables]);
  const parsed = useMemo(() => {
    try { return { config: root?.files[STATUS_CONFIG_FILE] ? readStatusConfig(root.files[STATUS_CONFIG_FILE]) : initialStatusConfig(variables), error: "" }; }
    catch (error) { return { config: initialStatusConfig([]), error: error instanceof Error ? error.message : "Invalid status settings." }; }
  }, [root, variables]);
  const { config } = parsed;
  const previewDefaults = useMemo(() => statusPreviewValues(variables), [variables]);
  const previewValues = useMemo(() => statusPreviewValues(variables, previewOverrides), [variables, previewOverrides]);
  const { category: activeCategory, fields: categoryFields, selected } = statusBuilderSelection(config, categorySelection.id, selectedId);
  const category = activeCategory.id;
  const disabled = readOnly || !!parsed.error;
  const requiredCharacters = [...new Set([...(selected?.characterIds ?? []), ...(selected?.characterId ? [selected.characterId] : [])])];
  const vn = isVnInterface(root);
  const characters = useMemo(() => entries.filter(entry => entry.role === "character" && entry.enabled !== false), [entries]);
  function selectCategory(id: string) {
    setCategorySelection(current => ({ id, revision: current.revision + 1 }));
  }

  function mutateConfig(update: (current: StatusConfig) => StatusConfig) {
    const store = useEditorStore.getState();
    const currentRoot = store.worldDraft.rootComponent;
    if (!currentRoot || store.readOnlyInspect || store.guestMode || store.editingLocked || parsed.error) return false;
    try {
      const current = currentRoot.files[STATUS_CONFIG_FILE] ? readStatusConfig(currentRoot.files[STATUS_CONFIG_FILE]) : config;
      const next = update(current);
      if (next === current) return false;
      store.updateRootComponent({ files: installStatusSettings(currentRoot, next, templates) });
      setError("");
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to update status settings.");
      return false;
    }
  }
  function changeConfig(updates: Partial<StatusConfig>) {
    mutateConfig(current => ({ ...current, ...updates }));
  }
  function changeField(updates: Partial<StatusField>) {
    if (!selected) return;
    // Debounced edits merge against the latest draft, including intervening edits.
    const changed = mutateConfig(current => current.fields.some(field => field.id === selected.id)
      ? { ...current, fields: current.fields.map(field => field.id === selected.id ? { ...field, ...updates } : field) }
      : current);
    if (changed && updates.group !== undefined) {
      setSelectedId(selected.id);
      selectCategory(updates.group);
    }
  }
  function changeCurrency(update: Partial<StatusCurrency>) {
    mutateConfig(current => ({ ...current, fields: current.fields.map(field => field.id === selected?.id
      ? { ...field, currency: { ...normalizeStatusCurrency(field.currency), ...update } } : field) }));
  }
  function move(direction: number) {
    if (!selected) return;
    mutateConfig(current => {
      const peers = current.fields.filter(field => field.group === selected.group);
      const from = peers.findIndex(field => field.id === selected.id), to = from + direction;
      if (from < 0 || to < 0 || to >= peers.length) return current;
      return applyStatusDrop(current, visibleVariables, `field:${selected.id}`, `field:${peers[to].id}`);
    });
  }

  if (!root) return <p className="p-4 text-sm text-muted-foreground">{t("visualizations.noInterface", "Save the card to open its visualizations.")}</p>;

  return <div className="@container min-w-0 space-y-4 pb-8" data-visualizations-workspace>
    <header className="border-b border-primary/25 pb-4">
      <h2 className="text-xl font-semibold text-foreground">{t("visualizations.workspaceTitle", "Player stats")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{vn ? "Players open Status from the story menu." : "Players open Stats from Story tools."}</p>
    </header>
    <div role="group" aria-label="Visualization workspace" className="grid grid-cols-2 gap-2 @4xl:hidden">
      {(["build", "preview"] as const).map(view => <button type="button" key={view} aria-pressed={pane === view} onClick={() => setPane(view)} className="min-h-11 rounded-md border border-border px-3 text-sm font-medium aria-pressed:border-primary/70 aria-pressed:bg-primary/10 aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-primary">{view === "build" ? "Fields" : "Preview"}</button>)}
    </div>
    {(error || parsed.error) && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error || parsed.error}</p>}
    <div className="grid min-w-0 gap-6 @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className={`@container min-w-0 space-y-4 ${pane === "preview" ? "hidden @4xl:block" : ""}`} data-visualization-editor>
        <fieldset disabled={disabled} className="min-w-0 disabled:opacity-60">
          <details className="space-y-3 rounded-xl border border-border bg-card/40 px-4 pb-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary">Sheet settings</summary>
            <div className="grid gap-3 @md:grid-cols-2">
              <label className="space-y-1.5 text-xs text-muted-foreground">Sheet title<DebouncedInput aria-label="Sheet title" value={config.title} onCommit={title => changeConfig({ title })} className={inputClass} /></label>
              <label className="space-y-1.5 text-xs text-muted-foreground">Subtitle<DebouncedInput aria-label="Status subtitle" value={config.subtitle} onCommit={subtitle => changeConfig({ subtitle })} className={inputClass} /></label>
              <label className="flex items-center gap-3 text-xs text-muted-foreground">Accent color<ColorPicker aria-label="Status accent color" value={config.accent} onValueChange={color => changeConfig({ accent: color })} className="h-11 w-12 cursor-pointer rounded border border-border bg-background p-1" /></label>
            </div>
            <section className="space-y-3 border-t border-border pt-3" aria-label="Edit categories">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Categories</h3>
                <button type="button" disabled={config.groups.length >= 24} onClick={() => mutateConfig(current => ({ ...current,
                  groups: [...current.groups, { id: `category-${crypto.randomUUID()}`, label: "New category" }] }))}
                  className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium hover:bg-accent disabled:opacity-40"><Plus size={14} aria-hidden="true" />Add category</button>
              </div>
              {config.groups.map((group, index) => <div key={group.id} className="flex items-center gap-2">
                <DebouncedInput aria-label={`Category label ${index + 1}`} value={group.label} maxLength={80}
                  onCommit={label => mutateConfig(current => ({ ...current, groups: current.groups.map(item => item.id === group.id ? { ...item, label: label.trim() || item.label } : item) }))}
                  className={inputClass} />
                <EditorDeleteControl disabled={config.groups.length <= 1} title={`Remove category ${group.label}`} onClick={() => {
                  mutateConfig(current => {
                    const groups = current.groups.filter(item => item.id !== group.id);
                    const fallback = groups.find(item => item.id === "overview")?.id ?? groups[0]?.id;
                    if (!fallback) return current;
                    return { ...current, groups, fields: current.fields.map(field => field.group === group.id ? { ...field, group: fallback } : field) };
                  });
                }} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10 disabled:opacity-30"><Trash2 size={15} aria-hidden="true" /></EditorDeleteControl>
              </div>)}
              <p className="text-xs text-muted-foreground">Removing a category moves its fields to a remaining category.</p>
            </section>
          </details>
        </fieldset>
        <StatusBuilder config={config} variables={visibleVariables} category={category} onCategoryChange={selectCategory} selectedId={selected?.id} disabled={disabled} onSelect={setSelectedId} onDrop={(active, over) => {
          let fieldId = active.startsWith("field:") ? active.slice(6) : "";
          const changed = mutateConfig(current => {
            const next = applyStatusDrop(current, visibleVariables, active, over);
            if (!fieldId && next !== current) fieldId = next.fields.find(field => !current.fields.some(previous => previous.id === field.id))?.id ?? "";
            return next;
          });
          if (changed) setSelectedId(fieldId);
        }} />
        {selected && <fieldset key={selected.id} disabled={disabled} data-visualization-field-settings className="min-w-0 space-y-4 rounded-xl border border-border bg-card/40 p-4 disabled:opacity-60">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <h3 className="min-w-0 break-words text-base font-semibold">{selected.label}</h3>
            <div className="flex shrink-0 items-center">
              <button type="button" title="Move up" aria-label="Move field up" disabled={categoryFields[0]?.id === selected.id} onClick={() => move(-1)} className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" title="Move down" aria-label="Move field down" disabled={categoryFields.at(-1)?.id === selected.id} onClick={() => move(1)} className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button>
              <EditorDeleteControl title="Remove field" onClick={() => mutateConfig(current => ({ ...current, fields: current.fields.filter(field => field.id !== selected.id) }))} className="inline-flex size-11 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"><Trash2 size={15} aria-hidden="true" /></EditorDeleteControl>
            </div>
          </div>
          <div className="grid gap-3 @md:grid-cols-2">
            <label className="space-y-1.5 text-xs text-muted-foreground">Label<DebouncedInput aria-label="Field label" value={selected.label} onCommit={label => changeField({ label })} className={inputClass} /></label>
            <label className="space-y-1.5 text-xs text-muted-foreground">Variable<Select compact aria-label="Field variable" value={selected.variableId} onValueChange={selectedValue => changeField({ variableId: selectedValue, path: "" })} className={inputClass}>
              <option value="">Choose a variable</option>{!visibleVariables.some(variable => variable.id === selected.variableId) && selected.variableId && <option value={selected.variableId}>Missing: {selected.variableId}</option>}{visibleVariables.map(variable => <option key={variable.id} value={variable.id}>{variable.name}</option>)}
            </Select></label>
            <label className="space-y-1.5 text-xs text-muted-foreground">Display<Select compact aria-label="Field display" value={selected.format} onValueChange={selectedValue => changeField({ format: selectedValue as StatusField["format"] })} className={inputClass}>
              <optgroup label="Values and economy"><option value="value">Text or number</option><option value="currency">Currency denominations</option><option value="scene">Scene badge</option></optgroup>
              <optgroup label="Resources and progress"><option value="bar">Resource bar</option><option value="resource">Layered resource bar</option><option value="segments">Attribute segments</option><option value="gauge">Icon gauge</option><option value="xp-ring">XP ring</option></optgroup>
              <optgroup label="Relationships"><option value="affinity">Centered affinity scale</option><option value="pips">Relationship pips</option></optgroup>
              <optgroup label="Collections"><option value="inventory">Inventory slots</option><option value="badges">Effect badges</option><option value="chips">Status chips</option></optgroup>
            </Select></label>
            <label className="space-y-1.5 text-xs text-muted-foreground">Category<Select compact aria-label="Field category" value={selected.group} onValueChange={selectedValue => changeField({ group: selectedValue as StatusField["group"] })} className={inputClass}>
              {config.groups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
            </Select></label>
            <label className="space-y-1.5 text-xs text-muted-foreground">Icon<DebouncedInput aria-label="Field icon" value={selected.icon} maxLength={8} onCommit={icon => changeField({ icon })} className={inputClass} /></label>
            <label className="flex items-center gap-3 text-xs text-muted-foreground">Color<ColorPicker aria-label="Field color"  value={selected.color} onValueChange={color => changeField({ color: color })} className="h-9 w-12 cursor-pointer rounded border border-border bg-background p-1" /></label>
            <label className="space-y-1.5 text-xs text-muted-foreground @md:col-span-2">JSON property (optional)<DebouncedInput aria-label="Field JSON property" value={selected.path} placeholder="e.g. health.current" onCommit={path => changeField({ path })} className={inputClass} /></label>
            {(characters.length > 0 || requiredCharacters.length > 0) && <details className="min-w-0 space-y-2 border-t border-border pt-2 @md:col-span-2">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary">Show after meeting{requiredCharacters.length ? ` (${requiredCharacters.length})` : ""}</summary>
              <p className="text-xs text-muted-foreground">Players must meet every selected character. With no selection, the builder infers a match from the field or variable name.</p>
              <div className="max-h-44 overflow-y-auto">
                {[...characters, ...requiredCharacters.filter(id => !characters.some(entry => entry.id === id)).map(id => ({ id, name: `Missing character (${id})` }))].map(entry => <label key={entry.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border px-1 text-sm">
                  <input type="checkbox" checked={requiredCharacters.includes(entry.id)} onChange={event => {
                    const ids = event.target.checked ? [...requiredCharacters, entry.id] : requiredCharacters.filter(id => id !== entry.id);
                    changeField({ characterId: undefined, characterIds: ids.length ? ids : undefined });
                  }} className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-primary" />
                  <span className="min-w-0 break-words">{entry.name}</span>
                </label>)}
              </div>
            </details>}
            {selected.format === "currency" && <CurrencySettings value={normalizeStatusCurrency(selected.currency)} onChange={changeCurrency} />}
            {selected.format === "gauge" && <label className="space-y-1.5 text-xs text-muted-foreground">Gauge shape<Select compact aria-label="Gauge shape" value={selected.gaugeShape} onValueChange={selectedValue => changeField({ gaugeShape: selectedValue as StatusField["gaugeShape"] })} className={inputClass}><option value="quarter">Quarter (¼)</option><option value="half">Half (½)</option><option value="full">Full circle</option></Select></label>}
            {selected.format === "pips" && <>
              <label className="space-y-1.5 text-xs text-muted-foreground">Pip shape<Select compact aria-label="Pip shape" value={selected.pipShape} onValueChange={selectedValue => changeField({ pipShape: selectedValue as StatusField["pipShape"] })} className={inputClass}><option value="heart">Hearts</option><option value="star">Stars</option><option value="diamond">Diamonds</option></Select></label>
              <label className="space-y-1.5 text-xs text-muted-foreground">Pip count<input aria-label="Pip count" type="number" min={1} max={20} value={selected.pipCount} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) changeField({ pipCount: Math.max(1, Math.min(20, Math.round(event.target.valueAsNumber))) }); }} className={inputClass} /></label>
            </>}
            {selected.format === "xp-ring" && <>
              <label className="space-y-1.5 text-xs text-muted-foreground">Level variable (optional)<Select compact aria-label="Level variable" value={selected.levelVariableId} onValueChange={selectedValue => changeField({ levelVariableId: selectedValue, levelPath: "" })} className={inputClass}><option value="">Progress only</option>{selected.levelVariableId && !visibleVariables.some(variable => variable.id === selected.levelVariableId) && <option value={selected.levelVariableId}>Missing: {selected.levelVariableId}</option>}{visibleVariables.map(variable => <option key={variable.id} value={variable.id}>{variable.name}</option>)}</Select></label>
              {selected.levelVariableId && <label className="space-y-1.5 text-xs text-muted-foreground">Level JSON property<DebouncedInput aria-label="Level JSON property" value={selected.levelPath} onCommit={levelPath => changeField({ levelPath })} className={inputClass} /></label>}
              <p className="text-xs text-muted-foreground @md:col-span-2">A brief glow plays when the bound level increases.</p>
            </>}
            {selected.format === "scene" && <label className="space-y-1.5 text-xs text-muted-foreground">Scene icon<Select compact aria-label="Scene icon" value={selected.sceneIcon} onValueChange={selectedValue => changeField({ sceneIcon: selectedValue as StatusField["sceneIcon"] })} className={inputClass}><option value="auto">Match weather or time of day</option><option value="field">Use field icon</option></Select></label>}
            {selected.format === "chips" && <p className="text-xs text-muted-foreground @md:col-span-2">Use effect names or objects with name, icon and remaining, expiresIn or turns. Effects with 1 or fewer remaining pulse once.</p>}
            {["bar", "segments", "gauge", "resource", "affinity", "pips", "xp-ring"].includes(selected.format) && <>
              <label className="space-y-1.5 text-xs text-muted-foreground">Minimum<input aria-label="Field minimum" type="number" value={selected.min} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) changeField({ min: event.target.valueAsNumber }); }} className={inputClass} /></label>
              <label className="space-y-1.5 text-xs text-muted-foreground">Maximum<input aria-label="Field maximum" type="number" value={selected.max} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) changeField({ max: event.target.valueAsNumber }); }} className={inputClass} /></label>
              <label className="space-y-1.5 text-xs text-muted-foreground">Maximum from variable<Select compact aria-label="Field maximum variable" value={selected.maxVariableId} onValueChange={selectedValue => changeField({ maxVariableId: selectedValue })} className={inputClass}><option value="">Use fixed maximum</option>{visibleVariables.map(variable => <option key={variable.id} value={variable.id}>{variable.name}</option>)}</Select></label>
              {selected.maxVariableId && <label className="space-y-1.5 text-xs text-muted-foreground">Maximum JSON property<DebouncedInput aria-label="Field maximum JSON property" value={selected.maxPath} onCommit={maxPath => changeField({ maxPath })} className={inputClass} /></label>}
              {selected.max <= selected.min && !selected.maxVariableId && <p role="alert" className="text-xs text-destructive @md:col-span-2">Maximum must be greater than minimum.</p>}
            </>}
          </div>
          {!visibleVariables.some(variable => variable.id === selected.variableId) && <p className="text-xs text-muted-foreground">This field needs a variable. <button type="button" className="text-primary underline" onClick={() => setSection("variables")}>Open Variables</button></p>}
        </fieldset>}
      </div>
      <div className={`@container min-w-0 space-y-3 self-start ${pane === "build" ? "hidden @4xl:block" : ""}`} data-visualization-preview>
        {vn ? <StatusLayoutPreview root={root} config={config} variables={previewValues} templates={templates} worldName={worldName} category={category} categoryRevision={categorySelection.revision} /> :
          <section aria-label="Stats preview" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
            <header className="min-w-0 border-b border-border px-4 py-3 @md:px-5">
              <h3 className="break-words text-lg font-semibold">{config.title}</h3>
              <p className="mt-0.5 break-words text-sm text-muted-foreground"><CardFormatTitle name={worldName} /></p>
            </header>
            <div className="min-w-0 p-4 @md:p-5">
              <StatusView key={`${previewScope}:${categorySelection.revision}`} config={config} variables={previewValues} initialCategory={category} preview classic />
            </div>
          </section>}
        <StatusPreviewValues key={previewScope} variables={previewVariables} values={previewDefaults} overrides={previewOverrides} onOverridesChange={overrides => setPreviewState({ scope: previewScope, overrides })} />
        <details className="space-y-3 border-b border-border pb-3">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary">{vn ? "Custom layout and agent" : "Ask the Studio agent"}</summary>
          {vn && <StatusDesignImport key={previewScope} root={root} variables={variables} config={config} templates={templates} worldName={worldName} previewValues={previewValues} category={category} disabled={readOnly || !!parsed.error} />}
          <StatusDesignAssistant disabled={readOnly} vn={vn} />
        </details>
      </div>
    </div>
  </div>;
}
