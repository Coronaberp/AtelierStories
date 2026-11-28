import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareAgentCardImport } from "./agent-card-import.js";

test("CCV2 import uses the same conversion as the UI, including greetings and lore", () => {
  const result = prepareAgentCardImport({ spec: "chara_card_v2", spec_version: "2.0", data: {
    name: "Mira", description: "A cartographer", first_mes: "Hello", alternate_greetings: ["Welcome"],
    character_book: { entries: [{ keys: ["map"], content: "A secret atlas", enabled: true }] },
  } });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.world.name, "Mira");
  assert.deepEqual(result.world.schema.entries.map(entry => entry.content), ["A cartographer", "Hello", "Welcome", "A secret atlas"]);
  assert.deepEqual(result.world.schema.entries.at(-1)?.keywords, ["map"]);
});

test("CCV2 import rejects malformed and non-CCV2 cards without throwing", () => {
  for (const card of [null, {}, { spec: "chara_card_v3", data: { name: "Mira" } },
    { spec: "chara_card_v2", data: { name: "Mira", description: 42 } },
    { spec: "chara_card_v2", data: { name: "Mira", character_book: { entries: [null] } } }]) {
    assert.equal(prepareAgentCardImport(card).success, false);
  }
  assert.equal(prepareAgentCardImport({ spec: "chara_card_v2", description: 42, data: { name: "Mira" } }).success, true);
});
