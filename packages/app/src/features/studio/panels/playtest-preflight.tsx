import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEditorStore } from "@/stores/editor";
import { runStudioPreflight, type StudioPreflightIssue, type StudioPreflightReport } from "../lib/preflight";

export type PlaytestPreflightDestination = "narratives" | "lorebook" | "mechanics" | "presentation";
type OpenEditor = (destination: PlaytestPreflightDestination, entityId?: string) => void;

const editorLabels: Record<PlaytestPreflightDestination, string> = {
  narratives: "Open Narratives",
  lorebook: "Open Lorebook",
  mechanics: "Open Mechanics",
  presentation: "Open Presentation",
};
const warningDestinations: Record<string, PlaytestPreflightDestination> = {
  "no-greeting": "narratives",
  "route-ending-uncovered": "narratives",
  "entry-undefined-macro": "lorebook",
  "entry-no-triggers": "lorebook",
  "inline-data-uri-in-entry": "lorebook",
  "scene-in-variable-updates": "lorebook",
  "behavior-self-loop-risk": "mechanics",
  "inline-data-uri-in-tsx": "presentation",
  "inline-data-uri-in-audio": "presentation",
  "opening-scene-reference-missing": "presentation",
  "scene-periods-incomplete": "presentation",
};

function hasIssues(report: StudioPreflightReport) {
  return report.blockingErrors.length > 0 || report.warnings.length > 0;
}

type Pending = { worldId: string; report: StudioPreflightReport; resolve: (proceed: boolean) => void };

export function usePlaytestPreflight(openEditor?: OpenEditor) {
  const [request, setRequest] = useState<Pending | null>(null);
  const pending = useRef<Pending | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.resolve(false);
      pending.current = null;
    };
  }, []);

  function finish(proceed: boolean) {
    pending.current?.resolve(proceed);
    pending.current = null;
    setRequest(null);
  }

  async function confirm(worldId: string) {
    const report = await runStudioPreflight(worldId);
    if (!mounted.current || useEditorStore.getState().serverWorldId !== worldId) return false;
    if (!hasIssues(report)) return true;
    return new Promise<boolean>((resolve) => {
      pending.current?.resolve(false);
      const next = { worldId, report, resolve };
      pending.current = next;
      setRequest(next);
    });
  }

  return { confirm, dialog: request ? <PlaytestPreflightDialog request={request} onFinish={finish} openEditor={openEditor} /> : null };
}

// eslint-disable-next-line react-refresh/only-export-components -- The dialog shares the controller's pending request lifetime.
function PlaytestPreflightDialog({ request, onFinish, openEditor }: { request: Pending; onFinish: (proceed: boolean) => void; openEditor?: OpenEditor }) {
  const idPrefix = useId();
  const [report, setReport] = useState(request.report);
  const [rules, setRules] = useState(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const submitted = useRef(new Map<string, string>());
  const variables = useEditorStore(state => state.worldDraft.variables);
  const worldEntries = useEditorStore(state => state.worldDraft.entries);
  const locked = useEditorStore(state => state.readOnlyInspect || state.editingLocked || state.guestMode);

  function editableVariable(issue: StudioPreflightIssue) {
    if (locked || issue.code !== "variable-no-behavior-rules") return undefined;
    return variables.find(variable => variable.id === issue.entityId && !variable.internal && (variable.aiAccess ?? "write") === "write");
  }

  const entries = [...report.blockingErrors, ...report.warnings];
  const editable = new Set(entries.flatMap(issue => {
    const variable = editableVariable(issue);
    return variable ? [variable.id] : [];
  }));
  const edits = new Map([...rules].flatMap(([id, text]) => editable.has(id) && text.trim() ? [[id, text.trim()] as const] : []));

  async function saveAndCheck() {
    if (!edits.size || saving.current) return;
    const current = useEditorStore.getState();
    if (current.serverWorldId !== request.worldId || current.readOnlyInspect || current.editingLocked || current.guestMode) {
      setError("This card is unavailable for editing.");
      return;
    }
    for (const [id, text] of edits) {
      const variable = current.worldDraft.variables.find(item => item.id === id && !item.internal && (item.aiAccess ?? "write") === "write");
      const existing = variable?.behaviorRules?.trim();
      if (!variable || (existing && existing !== text && existing !== submitted.current.get(id))) {
        setError("The variable changed while preflight was open. Reopen preflight to check the current card.");
        return;
      }
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = current.worldDraft.variables.map(variable => {
        const text = edits.get(variable.id);
        return text ? { ...variable, behaviorRules: text } : variable;
      });
      current.setField("variables", updated);
      submitted.current = edits;
      if (!await current.saveDraft()) {
        setError("The update rules could not be saved. Your edits are still here.");
        return;
      }
      const next = await runStudioPreflight(request.worldId);
      if (useEditorStore.getState().serverWorldId !== request.worldId) onFinish(false);
      else if (hasIssues(next)) setReport(next);
      else onFinish(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The saved card could not be checked again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving.current) onFinish(false); }}>
    <DialogContent showClose={false} className="flex max-w-2xl flex-col gap-0 overflow-hidden p-0">
      <DialogHeader className="shrink-0 px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
        <DialogTitle>Playtest preflight</DialogTitle>
        <DialogDescription>{report.blockingErrors.length ? "Resolve the blocking issues to start playtesting." : "Fix warnings here or playtest the saved card."}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
        {entries.map((issue, index) => {
          const variable = editableVariable(issue);
          const target = Object.hasOwn(warningDestinations, issue.code) ? warningDestinations[issue.code] : undefined;
          const destination = target === "lorebook" && worldEntries.some(entry => entry.id === issue.entityId && entry.role === "greeting")
            ? "narratives" : target;
          const fieldId = `${idPrefix}-${index}`;
          return <section key={`${issue.code}-${issue.entityId ?? ""}-${index}`} className="space-y-2 rounded-lg border border-border bg-background/40 p-3">
            <p className="break-words text-sm font-medium">{issue.severity === "error" && <strong className="mr-2 text-destructive">Blocking</strong>}{issue.message}</p>
            {issue.fix && <p className="break-words text-sm text-muted-foreground">{issue.fix}</p>}
            {variable && <div className="space-y-1">
              <label htmlFor={fieldId} className="block text-sm font-medium">Update rules for {variable.name || variable.id}</label>
              <textarea id={fieldId} rows={3} disabled={busy} value={rules.get(variable.id) ?? ""}
                onChange={event => {
                  const text = event.target.value;
                  setRules(previous => new Map(previous).set(variable.id, text));
                }}
                className="block min-h-20 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
            </div>}
            {!locked && destination && openEditor && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
              onFinish(false);
              openEditor(destination, issue.entityId);
            }}>{editorLabels[destination]}</Button>}
          </section>;
        })}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <DialogFooter className="shrink-0 border-t border-border px-4 py-3 sm:flex-wrap sm:px-6">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => onFinish(false)}>Cancel</Button>
        {!report.blockingErrors.length && <Button type="button" variant="outline" disabled={busy} onClick={() => onFinish(true)}>Playtest anyway</Button>}
        {editable.size > 0 && <Button type="button" disabled={busy || !edits.size} onClick={() => void saveAndCheck()}>
          {busy ? "Saving and checking…" : "Save and playtest"}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
