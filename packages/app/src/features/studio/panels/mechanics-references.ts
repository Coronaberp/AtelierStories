import type { Reaction, Variable } from "@yumina/engine";

type ReferenceKind = "trigger" | "condition" | "stop" | "operand" | "effect" | "activation" | "progression";

export interface MechanicsReference {
  variableId: string;
  behaviorId: string;
  reads: boolean;
  writes: boolean;
  reasons: ReferenceKind[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function indexMechanicsReferences(variables: readonly Variable[], behaviors: readonly Reaction[]) {
  const variableIds = new Set(variables.map(variable => variable.id));
  const byVariable = new Map<string, MechanicsReference[]>();
  const byBehavior = new Map<string, MechanicsReference[]>();

  for (const behavior of behaviors) {
    if (byBehavior.has(behavior.id)) continue;
    const references = new Map<string, MechanicsReference>();
    const add = (path: unknown, reason: ReferenceKind, access: "read" | "write" | "both") => {
      if (typeof path !== "string" || path.startsWith("@")) return;
      const id = variableIds.has(path) ? path : path.split(/[.\[]/, 1)[0];
      if (!id || !variableIds.has(id)) return;
      const existing = references.get(id) ?? {
        variableId: id, behaviorId: behavior.id, reads: false, writes: false, reasons: [],
      };
      existing.reads ||= access !== "write";
      existing.writes ||= access !== "read";
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
      references.set(id, existing);
    };

    const when = behavior.when.match?.variableId;
    if (behavior.when.eventType.startsWith("state:") && when?.operator === "eq") add(when.value, "trigger", "read");
    for (const condition of behavior.conditions) {
      add(condition.variableId, "condition", "read");
      add(condition.valueRef, "condition", "read");
    }
    for (const condition of behavior.stopConditions ?? []) {
      add(condition.variableId, "stop", "read");
      add(condition.valueRef, "stop", "read");
    }

    for (const effect of behavior.then) {
      if (effect.type === "set") {
        if (effect.path.startsWith("@vars.enabled.")) {
          add(effect.path.slice("@vars.enabled.".length), "activation", "write");
        } else {
          add(effect.path, "effect", effect.operation && effect.operation !== "set" ? "both" : "write");
        }
        add(effect.valueRef, "operand", "read");
        if (effect.valueRandom?.kind === "list") {
          add(effect.valueRandom.candidatesVar, "operand", "read");
          add(effect.valueRandom.historyVar, "operand", effect.valueRandom.cooldown ? "both" : "read");
        }
      } else if (effect.event.type === "progression:resolve") {
        // The native stage resolver reads and updates authored score, state,
        // checkpoints and milestones as a unit, rather than emitting set paths.
        const event = effect.event;
        add(event.checkpointVariableId, "progression", "both");
        add(event.readyVariableId, "progression", "write");
        add(event.phaseVariableId, "progression", "both");
        for (const value of Array.isArray(event.tracks) ? event.tracks : []) {
          const track = record(value);
          if (!track) continue;
          add(track.scoreVariableId, "progression", "both");
          add(track.stateVariableId, "progression", "both");
          for (const milestone of Object.values(record(track.milestoneVariables) ?? {})) add(milestone, "progression", "both");
        }
      }
    }

    byBehavior.set(behavior.id, [...references.values()]);
    for (const reference of references.values()) {
      const related = byVariable.get(reference.variableId) ?? [];
      related.push(reference);
      byVariable.set(reference.variableId, related);
    }
  }
  return { byVariable, byBehavior };
}
