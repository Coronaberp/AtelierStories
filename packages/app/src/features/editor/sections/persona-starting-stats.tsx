import { useEffect, useId, useRef, useState } from "react";
import { RotateCcw, Wand2 } from "lucide-react";
import type { PersonaPreset, WorldDefinition } from "@yumina/engine";
import { SortableDataTable, type DataColumn } from "@/components/arc/sortable-data-table/sortable-data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import "./persona-starting-stats.css";

type StartingStats = NonNullable<PersonaPreset["startingStats"]>;
type StatValue = StartingStats[string];
type WorldVariable = WorldDefinition["variables"][number];
type StatVariable = WorldVariable & { type: "number" | "string" | "boolean" };

interface PersonaStartingStatsProps {
  persona: PersonaPreset;
  variables: WorldDefinition["variables"];
  locked: boolean;
  onChange: (stats: StartingStats) => void;
  onConvert: () => void;
}

type StatRow = { id: string; name: string; value: StatValue; variable?: StatVariable };

const noOverrides: StartingStats = {};
const booleanOptions = [{ value: "true", label: "True" }, { value: "false", label: "False" }];
const inputClass = "h-9 w-full min-w-0 rounded-md px-2.5 text-sm";
const selectTriggerClass = "h-9 min-h-9 w-full rounded-md px-2.5 text-sm sm:min-h-9";

function isStatVariable(variable: WorldVariable): variable is StatVariable {
  return !variable.internal && variable.aiAccess !== "none" && variable.type !== "json";
}

function availableChoices(variable: StatVariable) {
  return [...new Set(variable.enumValues ?? [])].filter(choice => choice.length <= 100);
}

function boundNumber(value: number, variable: StatVariable) {
  return Math.min(variable.max ?? Infinity, Math.max(variable.min ?? -Infinity, value));
}

function seedValue(variable: StatVariable): StatValue {
  const value = variable.defaultValue;
  if (variable.type === "number") return boundNumber(typeof value === "number" && Number.isFinite(value) ? value : 0, variable);
  if (variable.type === "boolean") return value === true;
  const choices = availableChoices(variable);
  return typeof value === "string" && value.length <= 100 && (!choices.length || choices.includes(value))
    ? value : choices[0] ?? "";
}

function displayValue(value: StatValue) {
  if (typeof value === "boolean") return value ? "True" : "False";
  return value === "" ? "Empty text" : String(value);
}

function statRows(stats: StartingStats, variableById: Map<string, StatVariable>): StatRow[] {
  return Object.entries(stats).map(([id, value]) => {
    const variable = variableById.get(id);
    return { id, name: variable?.name || id, value, variable };
  });
}

function StatName({ row, inputId }: { row: StatRow; inputId?: string }) {
  if (row.variable && inputId) return <label className="persona-stat-name" htmlFor={inputId}>{row.name}</label>;
  return <span className="persona-stat-name">
    {row.name}{!row.variable && <span className="persona-stat-status">Unavailable variable</span>}
  </span>;
}

function NumericOverride({ id, label, value, variable, locked, onChange }: {
  id: string;
  label: string;
  value: StatValue;
  variable: StatVariable;
  locked: boolean;
  onChange: (value: number) => void;
}) {
  const current = typeof value === "number" ? String(value) : "";
  const [draft, setDraft] = useState(current);
  const editing = useRef(false);
  const mostRecentEdit = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!editing.current || value !== mostRecentEdit.current) setDraft(current);
  }, [current, value]);

  return <Input
    id={id}
    type="number"
    aria-label={label}
    value={draft}
    className={inputClass + " tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"}
    min={variable.min}
    max={variable.max}
    step="any"
    inputMode="decimal"
    readOnly={locked}
    onFocus={() => { editing.current = true; }}
    onChange={event => {
      if (locked) return;
      setDraft(event.currentTarget.value);
      const number = event.currentTarget.valueAsNumber;
      if (Number.isFinite(number) && boundNumber(number, variable) === number) {
        mostRecentEdit.current = number;
        onChange(number);
      }
    }}
    onBlur={event => {
      editing.current = false;
      const entered = event.currentTarget.value;
      const number = event.currentTarget.valueAsNumber;
      if (locked || entered === current || !Number.isFinite(number)) {
        setDraft(current);
        return;
      }
      const next = boundNumber(number, variable);
      setDraft(String(next));
      onChange(next);
    }}
    onKeyDown={event => {
      if (!locked && event.key === "Enter") {
        event.preventDefault();
        event.currentTarget.blur();
      }
      if (!locked && event.key === "Escape") {
        event.stopPropagation();
        setDraft(current);
      }
    }}
  />;
}

function OverrideValue({ id, row, locked, onChange }: {
  id: string;
  row: StatRow;
  locked: boolean;
  onChange: (value: StatValue) => void;
}) {
  const { name, value, variable } = row;
  if (!variable) return <span className="persona-stat-unavailable-value">{displayValue(value)}</span>;
  const label = `${name} starting value`;
  let control;
  if (variable.type === "number") {
    control = <NumericOverride id={id} label={label} value={value} variable={variable} locked={locked} onChange={onChange} />;
  } else if (variable.type === "boolean") {
    control = <Select id={id} aria-label={label} compact value={typeof value === "boolean" ? String(value) : ""}
      options={booleanOptions} placeholder="Choose value" disabled={locked} triggerClassName={selectTriggerClass}
      onValueChange={next => onChange(next === "true")} />;
  } else {
    const choices = availableChoices(variable);
    if (choices.length) {
      const stringValue = typeof value === "string" ? value : "";
      const options = choices.map(choice => ({ value: choice, label: displayValue(choice) }));
      if (typeof value === "string" && !choices.includes(value)) options.unshift({ value, label: displayValue(value) });
      control = <Select id={id} aria-label={label} compact value={stringValue} options={options}
        placeholder="Choose value" disabled={locked} triggerClassName={selectTriggerClass} onValueChange={onChange} />;
    } else {
      control = <Input id={id} aria-label={label} className={inputClass} value={typeof value === "string" ? value : ""}
        maxLength={100} readOnly={locked} onChange={event => onChange(event.currentTarget.value)} />;
    }
  }
  return <div className="persona-stat-value">
    {control}
    {typeof value !== variable.type && <span className="persona-stat-status">Saved value: {displayValue(value)}</span>}
  </div>;
}

export function PersonaStartingStats({ persona, variables, locked, onChange, onConvert }: PersonaStartingStatsProps) {
  const idPrefix = useId();
  const headingId = `${idPrefix}-stats`;
  const stats = persona.startingStats ?? noOverrides;
  const eligible = variables.filter(isStatVariable);
  const variableById = new Map(eligible.map(variable => [variable.id, variable]));
  const rows = statRows(stats, variableById);
  const available = eligible.filter(variable => !Object.hasOwn(stats, variable.id)).map(variable => ({
    value: variable.id, label: variable.name || variable.id,
  }));
  const cellId = (id: string) => `${idPrefix}-${encodeURIComponent(id)}`;

  function update(id: string, value: StatValue) {
    if (!locked && (!Object.hasOwn(stats, id) || stats[id] !== value)) onChange({ ...stats, [id]: value });
  }
  function useStoryDefault(id: string) {
    if (locked || !Object.hasOwn(stats, id)) return;
    const remaining = { ...stats };
    delete remaining[id];
    onChange(remaining);
  }

  const columns: DataColumn<StatRow>[] = [
    {
      key: "name", label: "Variable", width: "46%", sortable: true,
      render: (_value, row) => <StatName row={row} inputId={cellId(row.id)} />,
    },
    {
      key: "value", label: "Starting value", sortable: false, numeric: false,
      render: (_value, row) => <OverrideValue id={cellId(row.id)} row={row} locked={locked} onChange={value => update(row.id, value)} />,
    },
    {
      key: "actions", label: "Reset", width: 68, sortable: false,
      render: (_value, row) => <Button type="button" variant="ghost" size="icon" className="persona-stat-reset size-9 text-muted-foreground"
        aria-label={`Use story default for ${row.name}`} title={`Use story default for ${row.name}`}
        data-editor-control="mutate" disabled={locked} onClick={() => useStoryDefault(row.id)}>
        <RotateCcw aria-hidden="true" />
      </Button>,
    },
  ];

  return <section aria-labelledby={headingId} className="persona-starting-stats">
    <div className="persona-stats-toolbar">
      <h3 id={headingId}>Starting stats</h3>
      <div className="persona-stats-controls">
        <Select aria-label="Add override" compact value="" placeholder="Add override" disabled={locked || available.length === 0}
          options={available} triggerClassName="min-h-9 rounded-md px-2.5 text-xs sm:min-h-9" onValueChange={id => {
            const variable = variableById.get(id);
            if (variable) update(id, seedValue(variable));
          }} />
        <Button type="button" variant="outline" size="sm" disabled={locked} onClick={onConvert}
          data-editor-control="mutate" className="text-xs">
          <Wand2 aria-hidden="true" className="size-3.5" /> Convert for this story
        </Button>
      </div>
    </div>
    <div className="persona-stats-table">
      <SortableDataTable rows={rows} columns={columns} rowKey="id" caption="Persona starting stat overrides"
        emptyMessage="This persona uses the story’s starting values." selectable={false} />
    </div>
  </section>;
}

export function PersonaStatsSummary({ persona, variables }: Pick<PersonaStartingStatsProps, "persona" | "variables">) {
  const variableById = new Map(variables.filter(isStatVariable).map(variable => [variable.id, variable]));
  const rows = statRows(persona.startingStats ?? noOverrides, variableById);
  const columns: DataColumn<StatRow>[] = [
    { key: "name", label: "Stat", width: "56%", sortable: true, render: (_value, row) => <StatName row={row} /> },
    { key: "value", label: "Value", sortable: false, numeric: false,
      render: (_value, row) => <span className="persona-stat-summary-value">{displayValue(row.value)}</span> },
  ];
  return <div className="persona-starting-stats">
    <div className="persona-stats-table persona-stats-table--summary">
      <SortableDataTable rows={rows} columns={columns} rowKey="id" caption="Persona starting stat overrides"
        emptyMessage="This persona uses the story’s starting values." selectable={false} />
    </div>
  </div>;
}
