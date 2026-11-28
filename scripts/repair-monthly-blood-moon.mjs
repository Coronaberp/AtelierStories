/** Enable the engine's recurring variable clock on an existing academy card.
 * Dry-run by default; --apply saves with a backup and optimistic concurrency. */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GameStateManager, ReactionEvaluator, runReactionChain, worldDefinitionSchema } from "../packages/engine/dist/index.js";

const id = process.argv[2];
if (!/^[\da-f-]{36}$/i.test(id ?? "")) throw new Error("Pass the owned academy world UUID, optionally followed by --apply.");
const base = "http://127.0.0.1:3000";
const login = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" });
if (!login.ok) throw new Error(`Local sign-in failed: ${login.status}`);
const cookie = login.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
async function request(path, options = {}) {
  const response = await fetch(base + path, { ...options, headers: { Cookie: cookie, Origin: base, ...options.headers } });
  if (!response.ok) throw new Error(`Request failed: ${response.status} ${path}`);
  return response;
}
const world = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
const schema = structuredClone(world.schema);
for (const [behaviorId, active, heat] of [["blood-moon-rises", true, 60], ["blood-moon-wanes", false, 0]]) {
  const reaction = schema.reactions?.find(reaction => reaction.id === behaviorId);
  assert.ok(reaction, `Missing ${behaviorId}`);
  assert.equal(reaction.when.eventType, "state:crossed");
  assert.equal(reaction.when.match?.variableId?.value, "academy-day");
  reaction.when.match.repeatEvery = { operator: "eq", value: 30 };
  for (const condition of reaction.conditions) {
    if (condition.variableId === "blood-moon") condition.value = !active;
  }
  for (const effect of reaction.then) {
    if (effect.type !== "set") continue;
    if (effect.path === "blood-moon") effect.value = active;
    if (effect.path === "wolf-heat") effect.value = heat;
  }
  reaction.description = active
    ? "Every 30 Academy Days (30, 60, 90, ...), the Blood Moon rises and the gala begins, driving wolf heat."
    : "Three days after each monthly Blood Moon (33, 63, 93, ...), the gala ends and wolf heat resets.";
}
worldDefinitionSchema.parse(schema);
const withoutMoon = value => {
  const copy = structuredClone(value);
  copy.reactions = copy.reactions.filter(reaction => !["blood-moon-rises", "blood-moon-wanes"].includes(reaction.id));
  return copy;
};
assert.deepEqual(withoutMoon(schema), withoutMoon(world.schema), "Changes outside monthly behaviors");

function verifyMonthlyClock(definition) {
  const evaluator = new ReactionEvaluator();
  let manager = new GameStateManager(definition);
  const riseDays = [], waneDays = [];
  for (let day = 2; day <= 365; day++) {
    const oldValue = manager.get("academy-day");
    manager.set("academy-day", day);
    const result = runReactionChain(evaluator, manager, [{ type: "state:changed", variableId: "academy-day", oldValue, newValue: day }], definition.reactions, definition.rules);
    if (result.firedIds.includes("blood-moon-rises")) riseDays.push(day);
    if (result.firedIds.includes("blood-moon-wanes")) waneDays.push(day);
    const active = day >= 30 && day % 30 < 3;
    assert.equal(manager.get("blood-moon"), active, `Blood Moon on day ${day}`);
    assert.equal(manager.get("wolf-heat"), active ? 60 : 0, `Wolf Heat on day ${day}`);
    assert.equal(manager.get("academy-day"), day);
    const sameDay = runReactionChain(evaluator, manager, [{ type: "state:changed", variableId: "academy-day", oldValue: day, newValue: day }], definition.reactions, definition.rules);
    assert.equal(sameDay.firedIds.length, 0, `Duplicate event on day ${day}`);
    if (day === 45) manager = new GameStateManager(definition, manager.getSnapshot());
  }
  assert.deepEqual(riseDays, Array.from({ length: 12 }, (_, index) => (index + 1) * 30));
  assert.deepEqual(waneDays, riseDays.map(day => day + 3));
  return { riseDays, waneDays, reloadVerified: true, repeatedDayVerified: true };
}
const verification = verifyMonthlyClock(schema);
const out = fileURLToPath(new URL("../../output/monthly-behaviors-2026-10-05/", import.meta.url));
mkdirSync(out, { recursive: true });
writeFileSync(out + "candidate-world.json", JSON.stringify({ ...world, schema }, null, 2), { mode: 0o600 });
let backup;
if (process.argv.includes("--apply")) {
  backup = out + `world-before-${Date.now()}.json`;
  writeFileSync(backup, JSON.stringify(world, null, 2), { mode: 0o600 });
  await request(`/api/worlds/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
  const saved = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
  assert.deepEqual(saved.schema, schema, "Saved schema differs from source repair");
  verifyMonthlyClock(saved.schema);
  writeFileSync(out + "saved-world.json", JSON.stringify(saved, null, 2), { mode: 0o600 });
}
const report = { worldId: id, applied: !!backup, backup, ...verification };
writeFileSync(out + "verification.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
