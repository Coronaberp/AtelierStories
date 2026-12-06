import assert from "node:assert/strict";
import { test } from "node:test";
import { worldDefinitionSchema } from "@yumina/engine";
import { projectGreetingPreview } from "./greeting-preview-data";

const world = worldDefinitionSchema.parse({
  id: "opening-test", name: "Academy", description: "", author: "Test", settings: {},
  chapters: [{ id: "arrival", name: "Arrival", greetingIds: ["arrival-message"] }],
  variables: [
    { id: "energy", name: "Energy", type: "number", defaultValue: 2, max: 10 },
    { id: "control", name: "Control", type: "number", defaultValue: 1, internal: true },
  ],
  entries: [
    {
      id: "arrival-message", name: "Arrival", role: "greeting", section: "system-presets", position: 2,
      content: '[SPEAKER:{{user}}:normal] "{{char}}, I have {{energy}} energy."\n{{persona_backstory}}\n[CHOICES: ["Ask {{char}}", "Wait for {{user}}"]]',
      initialVariables: { Energy: 14, obsolete: 99 },
    },
    {
      id: "school-guide", name: "Guide", role: "character", section: "system-presets", content: "",
      portrait: "/cdn/guide-portrait", position: 0,
    },
    { id: "disabled", name: "Hidden", role: "character", section: "system-presets", content: "", enabled: false },
  ],
});
const opening = world.entries[0]!;

test("opening preview uses the native greeting shape, seeded variables and display persona", () => {
  const preview = projectGreetingPreview(world, opening, "Alex", { name: "Alex", appearance: "", personality: "", backstory: "A former apprentice." });
  assert.deepEqual(preview.state.variables, { energy: 10, control: 1 });
  assert.equal(preview.state.activeGreetingId, opening.id);
  assert.equal(preview.state.activeChapterId, "arrival");
  assert.deepEqual(preview.variableIdsByName, { Energy: "energy", Control: "control" });
  const message = preview.messages[0]!;
  assert.equal(message.role, "assistant");
  assert.equal(message.activeSwipeIndex, 0);
  assert.equal(message.stateSnapshot, preview.state);
  assert.match(String(message.content), /\[SPEAKER:Alex:normal\] "Guide, I have 10 energy\."\s+A former apprentice\./);
  const swipes = message.swipes as { content: string; createdAt: string; rawContent?: string }[];
  assert.match(swipes[0]!.content, /\[SPEAKER:\{\{user\}\}:normal\]/);
  assert.equal(swipes[0]!.rawContent, undefined);
  assert.deepEqual(preview.pendingChoices, ["Ask Guide", "Wait for {{user}}"]);
  assert.deepEqual(preview.entries.map(entry => entry.id), ["school-guide", "arrival-message"]);
  assert.equal(preview.entries[0]!.portrait, "/cdn/guide-portrait");
});

test("opening preview recomputes draft macros and applies allowed persona presets", () => {
  const preview = projectGreetingPreview(world, { ...opening, content: "Welcome {{user}}. Energy {{energy}}." }, "Player", null, { energy: 6, control: 90 });
  assert.equal(preview.greetingContent, "Welcome Player. Energy 6.");
  assert.deepEqual(preview.state.variables, { energy: 6, control: 1 });
  assert.deepEqual(preview.pendingChoices, []);
  assert.equal(opening.initialVariables?.Energy, 14);
});
