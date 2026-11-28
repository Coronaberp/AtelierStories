import { describe, expect, it } from "vitest";
import { GameStateManager } from "../state/game-state-manager.js";
import { createMockGameState, createMockVariable, createMockWorld } from "./test-utils.js";

const world = createMockWorld({ variables: [
  createMockVariable({ id: "phone_sms", type: "json", defaultValue: "[]" }),
  createMockVariable({ id: "contacts", type: "json", defaultValue: "{}" }),
  createMockVariable({ id: "log", type: "string", defaultValue: "Existing. " }),
] });
const first = { npcId: "coach", text: "Training, then lunch", read: false };
const second = { npcId: "coach", text: "Bring boots", read: false };
describe("legacy serialized JSON state", () => {
  it("normalizes array/object defaults so push and nested writes work on the first turn", () => {
    const manager = new GameStateManager(world);
    manager.applyEffects([
      { variableId: "phone_sms", operation: "push", value: first },
      { variableId: "contacts.coach", operation: "set", value: { name: "Coach" } },
    ]);
    expect(manager.get("phone_sms")).toEqual([first]);
    expect(manager.get("contacts")).toEqual({ coach: { name: "Coach" } });
    expect(world.variables[0]!.defaultValue).toBe("[]");
  });

  it("normalizes saved snapshots without mutating the caller's data", () => {
    const snapshot = createMockGameState({ variables: { phone_sms: JSON.stringify([first]), contacts: '{"coach":{"name":"Coach"}}' } });
    const manager = new GameStateManager(world, snapshot);
    manager.applyEffects([{ variableId: "phone_sms", operation: "push", value: second }]);
    expect(manager.get("phone_sms")).toEqual([first, second]);
    expect(snapshot.variables.phone_sms).toBe(JSON.stringify([first]));
    manager.loadSnapshot(snapshot);
    expect(manager.get("phone_sms")).toEqual([first]);
  });

  it("keeps JSON scalars, malformed text, and declared string variables unchanged", () => {
    const scalarWorld = createMockWorld({ variables: [
      ...["true", "12", '"text"', "null", "{broken"].map((defaultValue, i) => createMockVariable({ id: `json${i}`, type: "json", defaultValue })),
      createMockVariable({ id: "text", type: "string", defaultValue: "[]" }),
    ] });
    const manager = new GameStateManager(scalarWorld);
    expect(manager.getSnapshot().variables).toEqual(Object.fromEntries(scalarWorld.variables.map(v => [v.id, v.defaultValue])));
  });
});
