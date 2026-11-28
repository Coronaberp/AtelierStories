import assert from "node:assert/strict";
import test from "node:test";
import { getStoryStatus } from "./story-status";
import { initialStatusConfig, writeStatusConfig } from "../editor/lib/status-visualizations";
import type { GameState, Variable } from "@yumina/engine";

test("Chat stats reveal a relationship only after its bound characters enter confirmed active story", async () => {
  const entries = [{ id: "sera", name: "Sera", role: "character" }, { id: "rian", name: "Rian", role: "character" }];
  const variables = ["wallet", "rel-sera", "link", "unknown"].map(id => ({ id, name: id, type: "number", defaultValue: 0 })) satisfies Variable[];
  const config = initialStatusConfig(variables);
  config.fields[1] = { ...config.fields[1]!, label: "Sera affinity", characterId: "sera" };
  config.fields[2] = { ...config.fields[2]!, label: "Friendship", format: "pips", characterIds: ["sera", "rian"] };
  config.fields[3] = { ...config.fields[3]!, label: "Mystery affinity", format: "affinity" };
  const common = { world: { schema: { entries, variables, rootComponent: { files: { "status-config.ts": writeStatusConfig(config) } } } },
    state: { variables: { wallet: 101, "rel-sera": 25, link: 4, unknown: 5 } } as unknown as GameState };
  const noHistory = async () => [];
  const rumor = { id: "a", role: "assistant", status: "complete", content: "A letter mentions Sera and Rian.", swipes: [{ content: "A letter mentions Sera and Rian." }, { content: "[SPEAKER:Rian] Hello." }] };
  const partial = { id: "b", role: "assistant", status: "streaming", content: "[SPEAKER:Sera] Hello." };
  const before = await getStoryStatus({ ...common, messages: [rumor, partial] }, noHistory);
  assert.deepEqual(before.values, { wallet: 101 });
  const metSera = { ...partial, status: "complete" };
  const later = await getStoryStatus({ ...common, messages: [rumor, metSera] }, noHistory);
  assert.deepEqual(later.values, { wallet: 101, "rel-sera": 25 });
  const checked: string[] = [];
  const both = await getStoryStatus({ ...common, messages: [metSera], messageTotal: 80 }, async id => {
    checked.push(id);
    return ["rian"];
  });
  assert.deepEqual(both.values, { wallet: 101, "rel-sera": 25, link: 4 });
  assert.deepEqual(checked, ["b"]);
});
